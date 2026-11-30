import type {
  NarratedCapture,
  NarratedStart,
  NarratedStartOptions,
  NarratedTake,
  PageRecording,
} from "./contract.js";
import { gzipEvents } from "./recording-file.js";

// Set explicitly: every engine records four to six times heavier when it is
// unset, and WebKit ignores anything lower (ADR-0027).
const AUDIO_BITS_PER_SECOND = 32_000;
// MediaRecorder hands over its data every second, so a failure loses little.
const AUDIO_TIMESLICE_MS = 1_000;

// What `getUserMedia` rejects with when the Reviewer, the browser's memory of
// their answer, or the site's `Permissions-Policy` denies the microphone.
const REFUSED_ERRORS = new Set(["NotAllowedError", "SecurityError"]);

type Microphone =
  | { outcome: "granted"; stream: MediaStream }
  | { outcome: "refused" | "failed" };

async function requestMicrophone(): Promise<Microphone> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1 },
    });
    return { outcome: "granted", stream };
  } catch (error) {
    const refused =
      error instanceof DOMException && REFUSED_ERRORS.has(error.name);
    return { outcome: refused ? "refused" : "failed" };
  }
}

function release(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
}

/**
 * Requests the microphone, then records the page through the automatic
 * Recording's rrweb instance and the voice through `MediaRecorder`, until
 * `stop` or `discard`. Never throws: a failure releases the microphone.
 */
export async function startNarratedRecording(
  page: PageRecording,
  { onFailure }: NarratedStartOptions,
): Promise<NarratedStart> {
  const microphone = await requestMicrophone();
  if (microphone.outcome !== "granted") return { outcome: microphone.outcome };
  const { stream } = microphone;

  const events: unknown[] = [];
  const recordingId = crypto.randomUUID();
  const pageUrl = window.location.href;
  const startedAt = Date.now();
  const handBack = page.narrate((event) => events.push(event));
  if (!handBack) {
    release(stream);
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
    return { outcome: "failed" };
  }

  const chunks: Blob[] = [];
  let ended = false;

  function end() {
    ended = true;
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
    onFailure();
  }

  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  });
  recorder.addEventListener("error", fail);
  // A microphone unplugged or revoked mid-Recording ends its track.
  stream.getTracks().forEach((track) => {
    track.addEventListener("ended", fail);
  });

  const capture: NarratedCapture = {
    startedAt,
    async stop(): Promise<NarratedTake | null> {
      const stoppedAt = Date.now();
      // The last `dataavailable` fires before `stop`.
      const stopped =
        recorder.state === "inactive"
          ? Promise.resolve()
          : new Promise((resolve) => {
              recorder.addEventListener("stop", resolve, { once: true });
              recorder.stop();
            });
      end();
      await stopped;
      const audio = new Blob(chunks);
      // Whatever container the browser wrote is kept as is.
      const contentType =
        recorder.mimeType !== "" ? recorder.mimeType : (chunks[0]?.type ?? "");
      let compressed: Blob;
      try {
        compressed = await gzipEvents(events);
      } catch {
        return null;
      }
      return {
        recordingId,
        pageUrl,
        events: compressed,
        startedAt,
        durationMs: stoppedAt - startedAt,
        audio: [
          {
            bytes: new Uint8Array(await audio.arrayBuffer()),
            contentType,
            startedAt,
            durationMs: stoppedAt - startedAt,
          },
        ],
      };
    },
    discard() {
      if (ended) return;
      if (recorder.state !== "inactive") recorder.stop();
      end();
      chunks.length = 0;
      events.length = 0;
    },
  };
  return { outcome: "started", capture };
}
