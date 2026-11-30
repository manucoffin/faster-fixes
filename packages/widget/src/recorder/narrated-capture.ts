import type {
  NarratedAudio,
  NarratedCapture,
  NarratedKept,
  NarratedStart,
  NarratedStartOptions,
  NarratedTake,
  PageRecording,
} from "./contract.js";
import { isMicrophoneBlocked } from "./microphone-policy.js";
import { createNarratedLimits } from "./narrated-limits.js";
import { createNarratedTrail } from "./narrated-trail.js";
import type { PolicyDocument } from "./microphone-policy.js";
import { openNarratedStore } from "./narrated-store.js";
import type { NarratedStore } from "./narrated-store.js";
import { gzipEvents } from "./recording-file.js";

// Set explicitly: every engine records four to six times heavier when it is
// unset, and WebKit ignores anything lower (ADR-0027).
const AUDIO_BITS_PER_SECOND = 32_000;
// MediaRecorder hands over its data every second, and the events are written
// at the same pace, so a failure or an unload loses little.
const AUDIO_TIMESLICE_MS = 1_000;
const EVENTS_FLUSH_MS = 1_000;
// Often enough that the stop at the maximum duration is within a blink of it.
const LIMITS_CHECK_MS = 250;
// The Trail is rewritten whole, so less often than the events.
const TRAIL_FLUSH_MS = 5_000;
// One page session in this document: crossing a full page load is document 2.
const AUDIO_SEGMENT = 0;

type Microphone =
  | { outcome: "granted"; stream: MediaStream }
  | { outcome: "refused" | "blocked" | "failed" };

async function requestMicrophone(): Promise<Microphone> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1 },
    });
    return { outcome: "granted", stream };
  } catch (error) {
    if (!(error instanceof DOMException)) return { outcome: "failed" };
    // The Reviewer's answer, given now or remembered by the browser.
    if (error.name === "NotAllowedError") return { outcome: "refused" };
    // Firefox's answer to a policy that denies the microphone.
    if (error.name === "SecurityError") return { outcome: "blocked" };
    return { outcome: "failed" };
  }
}

function release(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
}

// The last take's erase. A new Recording waits for it: the store holds one
// Recording per origin, and a late erase would wipe the new one.
let pendingErase: Promise<unknown> = Promise.resolve();

function readLocalStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

async function openStore() {
  try {
    return await openNarratedStore({
      indexedDB: window.indexedDB,
      localStorage: readLocalStorage(),
      now: Date.now,
      page: window,
    });
  } catch {
    return null;
  }
}

/** Erases the store once, after every write already queued. */
function eraser(store: NarratedStore, writes: () => Promise<unknown>) {
  let erasing: Promise<void> | null = null;
  return () => {
    erasing ??= writes()
      .then(() => store.erase())
      .then(() => store.close());
    pendingErase = erasing;
    return erasing;
  };
}

/**
 * Requests the microphone while the config read again on "Start recording"
 * settles, then records the page through `page`'s rrweb instance and the
 * voice through `MediaRecorder`, until
 * `stop` or `discard`. Everything is written to the origin's local store as
 * it is produced, and the take is read back from it at the stop. Never throws:
 * a failure releases the microphone and erases the store.
 */
export async function startNarratedRecording(
  page: PageRecording,
  { onFailure, onLimit, offer, diagnostics }: NarratedStartOptions,
): Promise<NarratedStart> {
  // Never prompts on a site that denies the microphone.
  if (isMicrophoneBlocked(document as PolicyDocument)) {
    return { outcome: "blocked" };
  }
  await pendingErase;
  // Opened before the microphone: a store that cannot open never prompts.
  const opened = await openStore();
  if (!opened) return { outcome: "failed" };
  const store: NarratedStore = opened;
  // The config read again on "Start recording" decides before anything is
  // recorded: a server that no longer offers it never gets a Recording.
  const [microphone, offered] = await Promise.all([requestMicrophone(), offer]);
  if (!offered) {
    if (microphone.outcome === "granted") release(microphone.stream);
    store.close();
    return { outcome: "withdrawn" };
  }
  if (microphone.outcome !== "granted") {
    store.close();
    return { outcome: microphone.outcome };
  }
  const { stream } = microphone;
  const { maxDurationSeconds } = offered;

  const recordingId = crypto.randomUUID();
  const pageUrl = window.location.href;
  const startedAt = Date.now();
  const begun = await store.begin({
    recordingId,
    pageUrl,
    startedAt,
    maxDurationSeconds,
  });
  if (!begun) {
    release(stream);
    store.close();
    return { outcome: "failed" };
  }

  const limits = createNarratedLimits({
    startedAt,
    maxDurationMs: maxDurationSeconds * 1_000,
    now: Date.now,
  });

  // Writes run one after the other, so the store keeps the order they were
  // produced in. A write that fails ends the chain: the Recording stops there.
  let writes = Promise.resolve(true);
  let pendingEvents: unknown[] = [];
  const erase = eraser(store, () => writes);

  // The Ring Buffer's tail as it stands, then every entry from now on.
  const trail = diagnostics
    ? createNarratedTrail({ before: diagnostics.snapshot() })
    : null;
  let trailChanged = trail !== null;
  const unsubscribe =
    trail && diagnostics
      ? diagnostics.subscribe((item) => {
          trail.add(item);
          trailChanged = true;
        })
      : () => undefined;

  // Outside the chain of writes: the Trail never stops a Recording. A write
  // that lands after an erase finds no Recording and changes nothing.
  function flushTrail() {
    if (!trail || !trailChanged) return Promise.resolve(true);
    trailChanged = false;
    return store.writeTrail(trail.trail()).catch(() => false);
  }

  // "Record again" and discard drop the Trail with the rest.
  function forget() {
    unsubscribe();
    return erase();
  }

  function write(operation: () => Promise<boolean>) {
    writes = writes.then(async (ok) => {
      if (!ok) return false;
      const written = await operation().catch(() => false);
      if (!written) fail();
      return written;
    });
    return writes;
  }

  function flushEvents() {
    if (pendingEvents.length === 0) return;
    const batch = pendingEvents;
    pendingEvents = [];
    void write(() => store.appendEvents(batch));
    weighEvents(batch);
  }

  // Each batch gzipped on its own weighs more than it will in the file: the
  // weight errs on the heavy side. Uncompressed when that fails.
  function weighEvents(batch: unknown[]) {
    gzipEvents(batch).then(
      (compressed) => limits.addEvents(compressed.size),
      () => limits.addEvents(JSON.stringify(batch).length),
    );
  }

  // The page is going away: the store takes these in `localStorage` at once,
  // where a queued write would never run.
  function onPageHide() {
    if (pendingEvents.length === 0) return;
    const batch = pendingEvents;
    pendingEvents = [];
    void store.appendEvents(batch);
  }

  const handBack = page.narrate((event) => pendingEvents.push(event));
  if (!handBack) {
    release(stream);
    void forget();
    return { outcome: "failed" };
  }
  const releasePage: () => void = handBack;

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, {
      audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
    });
    recorder.start(AUDIO_TIMESLICE_MS);
  } catch {
    releasePage();
    release(stream);
    void forget();
    return { outcome: "failed" };
  }

  let ended = false;
  let stoppedAt: number | null = null;
  const flushTimer = setInterval(flushEvents, EVENTS_FLUSH_MS);
  const trailTimer = setInterval(() => void flushTrail(), TRAIL_FLUSH_MS);
  // Told once: the Widget stops the Recording, as the Reviewer would.
  const limitsTimer = setInterval(() => {
    if (ended || !limits.reached()) return;
    clearInterval(limitsTimer);
    onLimit();
  }, LIMITS_CHECK_MS);
  window.addEventListener("pagehide", onPageHide);

  function end() {
    ended = true;
    clearInterval(flushTimer);
    clearInterval(trailTimer);
    clearInterval(limitsTimer);
    window.removeEventListener("pagehide", onPageHide);
    recorder.removeEventListener("error", fail);
    stream.getTracks().forEach((track) => {
      track.removeEventListener("ended", fail);
    });
    releasePage();
    release(stream);
  }

  function fail() {
    if (ended) return;
    if (recorder.state !== "inactive") recorder.stop();
    end();
    pendingEvents = [];
    void forget();
    onFailure();
  }

  recorder.addEventListener("dataavailable", (event) => {
    const chunk = event.data;
    if (chunk.size === 0) return;
    limits.addAudio(chunk.size);
    // Whatever container the browser wrote is kept as is.
    const contentType =
      recorder.mimeType !== "" ? recorder.mimeType : chunk.type;
    // The last chunk arrives after the stop, which ends the segment.
    const durationMs = (stoppedAt ?? Date.now()) - startedAt;
    void write(async () =>
      store.appendAudio({
        segment: AUDIO_SEGMENT,
        contentType,
        startedAt,
        durationMs,
        bytes: new Uint8Array(await chunk.arrayBuffer()),
      }),
    );
  });
  recorder.addEventListener("error", fail);
  // A microphone unplugged or revoked mid-Recording ends its track.
  stream.getTracks().forEach((track) => {
    track.addEventListener("ended", fail);
  });

  // One after the other, so the last note typed is the one kept.
  let noteWrite = Promise.resolve(true);
  const kept: NarratedKept = {
    writeNote: (note) =>
      (noteWrite = noteWrite.then(() => store.writeNote(note))),
    requestSend: () => flushTrail().then(() => store.requestSend()),
    erase: forget,
  };

  async function readTake(at: number): Promise<NarratedTake | null> {
    const written = await write(() => store.stop(at));
    if (!written) return null;
    void flushTrail();
    const reading = await store.read();
    if (!reading.ok || !reading.recording) return null;
    const durationMs = at - startedAt;
    const audio = reading.recording.audio.map(
      (segment): NarratedAudio => ({
        bytes: segment.bytes,
        contentType: segment.contentType,
        startedAt: segment.startedAt,
        durationMs: Math.min(segment.durationMs, durationMs),
      }),
    );
    // A take stopped within a few tens of milliseconds holds no audio yet:
    // it is sent as one empty segment, as the server takes it.
    if (audio.length === 0) {
      audio.push({
        bytes: new Uint8Array(),
        contentType: recorder.mimeType,
        startedAt,
        durationMs,
      });
    }
    let events: Blob;
    try {
      events = await gzipEvents(reading.recording.events);
    } catch {
      return null;
    }
    return {
      recordingId,
      pageUrl,
      events,
      startedAt,
      durationMs,
      audio,
      trail: () => trail?.trail() ?? null,
      kept,
    };
  }

  const capture: NarratedCapture = {
    startedAt,
    timeLeftSeconds: limits.timeLeftSeconds,
    async stop(): Promise<NarratedTake | null> {
      if (ended) return null;
      const at = Date.now();
      stoppedAt = at;
      // From the stop until "Send", a ring of the latest entries.
      trail?.stop();
      // Set now, so a track ending while the recorder finishes is no failure.
      ended = true;
      // The last `dataavailable` fires before `stop`, and only while the
      // microphone is still open: it is released after.
      if (recorder.state !== "inactive") {
        await new Promise((resolve) => {
          recorder.addEventListener("stop", resolve, { once: true });
          recorder.stop();
        });
      }
      end();
      flushEvents();
      const take = await readTake(at);
      if (!take) void forget();
      return take;
    },
    discard() {
      if (ended) return;
      if (recorder.state !== "inactive") recorder.stop();
      end();
      pendingEvents = [];
      void forget();
    },
  };
  return { outcome: "started", capture };
}
