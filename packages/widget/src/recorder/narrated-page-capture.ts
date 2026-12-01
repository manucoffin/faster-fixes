// The page side of a narrated Recording: the events, the Diagnostic Trail and
// the limits, written to the origin's local store as they are produced. It
// needs no microphone: the voice is attached to it, one segment at a time.
import type { DiagnosticsRecorder } from "@fasterfixes/core";

import type { NarratedKept, NarratedTake, PageRecording } from "./contract.js";
import {
  createNarratedLimits,
  resumeNarratedLimits,
} from "./narrated-limits.js";
import type {
  NarratedStore,
  NarratedStoreStart,
  StoredNarratedRecording,
} from "./narrated-store.js";
import {
  eraser,
  readNarratedTake,
  stopNarratedByItself,
} from "./narrated-take.js";
import { createNarratedTrail } from "./narrated-trail.js";
import type { NarratedVoice } from "./narrated-voice.js";
import { gzipEvents } from "./recording-file.js";

// The events are written at the pace the recorder hands its audio over, so a
// failure or an unload loses little.
const EVENTS_FLUSH_MS = 1_000;
// Often enough that the stop at the maximum duration is within a blink of it.
const LIMITS_CHECK_MS = 250;
// The Trail is rewritten whole, so less often than the events.
const TRAIL_FLUSH_MS = 5_000;

// Uncompressed when gzip fails: heavier still.
function weigh(events: unknown[]) {
  return gzipEvents(events).then(
    (compressed) => compressed.size,
    () => JSON.stringify(events).length,
  );
}

export type NarratedPageCapture = {
  startedAt: number;
  timeLeftSeconds: () => number | null;
  /**
   * Writes `voice`'s chunks as its segment, until the stop. `false`, the
   * voice discarded, when the Recording has already ended.
   */
  attachVoice: (voice: NarratedVoice) => boolean;
  /** Ends the Recording and reads its take back from the store. */
  stop: () => Promise<NarratedTake | null>;
  /** Ends the Recording and erases what the origin held of it. */
  discard: () => void;
  /**
   * Ends a resumed Recording that cannot go on, at the last instant it
   * captured, and hands its take to `onStoppedByItself`; `onFailure` when it
   * cannot be read. Does nothing on a capture that is not resumed.
   */
  stopByItself: () => void;
  /** The number the next audio segment takes. */
  nextSegment: () => number;
};

/**
 * Records the page into the store for the Recording `recording` names, which
 * the store already holds. `null`, the store erased, when the page is not
 * being recorded. A write that fails ends the Recording: everything is
 * dropped and `onFailure` is called once. A resumed Recording, `held` being
 * what the store held at the resume, is stopped by itself instead through
 * `onStoppedByItself` and nothing is dropped; `held` counts toward the limits,
 * and its Trail is rebuilt and goes on. With `diagnostics` null, or a
 * resumed Recording that started with no Trail, the Trail the store holds is
 * left as it is.
 *
 * A hidden page is no failure: its voice ending and its writes refused drop
 * nothing. Shown again from the back/forward cache, the old voice is let go,
 * the capture counts as resumed and `onRestored` asks for the next segment.
 */
export function captureNarratedPage({
  store,
  page,
  recording,
  held,
  diagnostics,
  onLimit,
  onFailure,
  onStoppedByItself,
  onRestored,
  now,
}: {
  store: NarratedStore;
  page: PageRecording;
  recording: NarratedStoreStart;
  held?: Pick<StoredNarratedRecording, "events" | "audio" | "trail">;
  diagnostics: Pick<DiagnosticsRecorder, "snapshot" | "subscribe"> | null;
  onLimit: () => void;
  onFailure: () => void;
  onStoppedByItself?: (take: NarratedTake) => void;
  onRestored?: () => void;
  now: () => number;
}): NarratedPageCapture | null {
  const { startedAt, maxDurationSeconds } = recording;
  const limits = held
    ? resumeNarratedLimits({
        held: { startedAt, maxDurationSeconds, audio: held.audio },
        heldEventBytes: weigh(held.events),
        now,
      })
    : createNarratedLimits({
        startedAt,
        maxDurationMs: maxDurationSeconds * 1_000,
        now,
      });

  // Writes run one after the other, so the store keeps the order they were
  // produced in. A write that fails ends the chain: the Recording stops there.
  let writes = Promise.resolve(true);
  let pendingEvents: unknown[] = [];
  const erase = eraser(store, () => writes);
  let voice: NarratedVoice | null = null;
  // Numbered after every segment held: a page session the microphone never
  // answered in has none.
  let lastSegment = Math.max(-1, ...(held?.audio ?? []).map((s) => s.segment));
  // A page after a load, or restored from the back/forward cache, is
  // stopped by itself rather than dropped.
  let resumed = held !== undefined;

  // The Ring Buffer's tail as it stands, then every entry from now on. After
  // a page load, the stored Trail goes on and this page's Ring Buffer joins it.
  const heldTrail = held ? held.trail : undefined;
  const trail =
    diagnostics && heldTrail !== null
      ? createNarratedTrail({
          before: diagnostics.snapshot(),
          ...(heldTrail && { held: { trail: heldTrail, startedAt } }),
        })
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
      const hidesBefore = hides;
      const written = await operation().catch(() => false);
      // Refused or aborted because the page was hidden: that write is lost,
      // the chain goes on for a page restored from the back/forward cache.
      if (!written && (pageHidden || hides !== hidesBefore)) return true;
      if (!written) failToWrite();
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
  // weight errs on the heavy side.
  function weighEvents(batch: unknown[]) {
    void weigh(batch).then(limits.addEvents);
  }

  // Set from `pagehide` to `pageshow`: the page going away ends the
  // microphone's track and the recorder with it, and the next page resumes.
  // Safari keeps the page in its back/forward cache even while recording.
  let pageHidden = false;
  let hides = 0;
  function onPageShow(event: Event) {
    pageHidden = false;
    if (ended || !(event as PageTransitionEvent).persisted) return;
    // Restored: the page's own recorder takes the full snapshot and its
    // back/forward marker; the voice starts over as a new segment.
    voice?.discard();
    voice = null;
    resumed = true;
    onRestored?.();
  }

  // The page is going away: the store takes these in `localStorage` at once,
  // where a queued write would never run.
  function onPageHide() {
    pageHidden = true;
    hides += 1;
    // The Trail's entries since its last write, so the last error before a
    // navigation is kept.
    if (trail && trailChanged) {
      trailChanged = false;
      void store.writeTrail(trail.trail());
    }
    if (pendingEvents.length === 0) return;
    const batch = pendingEvents;
    pendingEvents = [];
    void store.appendEvents(batch);
  }

  const releasePage = page.narrate((event) => pendingEvents.push(event));
  if (!releasePage) {
    // A resumed Recording stays on the origin, for the next load to settle.
    if (!resumed) void forget();
    return null;
  }

  let ended = false;
  const flushTimer = setInterval(flushEvents, EVENTS_FLUSH_MS);
  const trailTimer = setInterval(() => void flushTrail(), TRAIL_FLUSH_MS);
  // At once, so a load within the first interval finds a Trail to go on.
  void flushTrail();
  // Told once: the Widget stops the Recording, as the Reviewer would.
  const limitsTimer = setInterval(() => {
    if (ended || !limits.reached()) return;
    clearInterval(limitsTimer);
    onLimit();
  }, LIMITS_CHECK_MS);
  window.addEventListener("pagehide", onPageHide);
  window.addEventListener("pageshow", onPageShow);

  function end() {
    ended = true;
    clearInterval(flushTimer);
    clearInterval(trailTimer);
    clearInterval(limitsTimer);
    window.removeEventListener("pagehide", onPageHide);
    window.removeEventListener("pageshow", onPageShow);
    releasePage?.();
  }

  function fail() {
    if (ended || pageHidden) return;
    voice?.discard();
    end();
    pendingEvents = [];
    void forget();
    onFailure();
  }

  // On a resumed page, the store failing keeps what it already holds.
  function failToWrite() {
    if (resumed && onStoppedByItself) stopByItself();
    else fail();
  }

  function stopByItself() {
    if (ended || pageHidden || !resumed || !onStoppedByItself) return;
    const report = onStoppedByItself;
    voice?.discard();
    end();
    flushEvents();
    void writes
      .then(() => store.read())
      .then((reading) =>
        reading.ok && reading.recording
          ? stopNarratedByItself(store, reading.recording, {
              emptyContentType: voice?.contentType() ?? "",
              kept,
            })
          : null,
      )
      .then((take) => {
        if (take) report(take);
        else onFailure();
      });
  }

  // One after the other, so the last note typed is the one kept.
  let noteWrite = Promise.resolve(true);
  const kept: NarratedKept = {
    writeNote: (note) =>
      (noteWrite = noteWrite.then(() => store.writeNote(note))),
    requestSend: () => flushTrail().then(() => store.requestSend()),
    erase: forget,
  };

  async function readTake(at: number) {
    const written = await write(() => store.stop(at));
    if (!written) return null;
    void flushTrail();
    return readNarratedTake(store, {
      emptyContentType: voice?.contentType() ?? "",
      ...(trail && { trail: () => trail.trail() }),
      kept,
    });
  }

  return {
    startedAt,
    timeLeftSeconds: limits.timeLeftSeconds,
    attachVoice(next) {
      if (ended) {
        next.discard();
        return false;
      }
      voice = next;
      lastSegment = Math.max(lastSegment, next.segment);
      next.pipe((chunk) => {
        limits.addAudio(chunk.data.size);
        const { data, ...segment } = chunk;
        void write(async () =>
          store.appendAudio({
            ...segment,
            bytes: new Uint8Array(await data.arrayBuffer()),
          }),
        );
      }, fail);
      return true;
    },
    async stop() {
      if (ended) return null;
      const at = now();
      // From the stop until "Send", a ring of the latest entries.
      trail?.stop();
      // Set now, so a failure while the recorder finishes drops nothing.
      ended = true;
      await voice?.stop(at);
      end();
      flushEvents();
      const take = await readTake(at);
      if (!take) void forget();
      return take;
    },
    discard() {
      if (ended) return;
      voice?.discard();
      end();
      pendingEvents = [];
      void forget();
    },
    stopByItself,
    nextSegment: () => lastSegment + 1,
  };
}
