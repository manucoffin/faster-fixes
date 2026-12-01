// One audio segment of a narrated Recording: one microphone stream recorded
// by one `MediaRecorder`, from its start to its stop. A Recording holds one
// per page session; the page side writes what it hands over.
import type { NarratedAudioChunk } from "./narrated-store.js";

// Set explicitly: every engine records four to six times heavier when it is
// unset, and WebKit ignores anything lower (ADR-0027).
const AUDIO_BITS_PER_SECOND = 32_000;
// MediaRecorder hands over its data every second, so a failure or an unload
// loses little.
const AUDIO_TIMESLICE_MS = 1_000;

/** A chunk as the recorder hands it over, its bytes still in a `Blob`. */
export type NarratedVoiceChunk = Omit<NarratedAudioChunk, "bytes"> & {
  data: Blob;
};

export type NarratedVoice = {
  segment: number;
  /** When this segment's recorder started, on the Recording's clock. */
  startedAt: number;
  /** As `MediaRecorder` reports it, codecs included; may be empty. */
  contentType: () => string;
  /**
   * Hands every chunk to `sink`, the ones already recorded first, and calls
   * `onFailure` once when the microphone ends or the recorder fails.
   */
  pipe: (
    sink: (chunk: NarratedVoiceChunk) => void,
    onFailure: () => void,
  ) => void;
  /**
   * Ends the segment at `at`: resolves once the last chunk is handed over,
   * then releases the microphone.
   */
  stop: (at: number) => Promise<void>;
  /** Ends the segment at once, hands nothing more, releases the microphone. */
  discard: () => void;
};

function release(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
}

/**
 * Starts recording `stream` as segment `segment`. `null`, the microphone
 * released, when the recorder cannot start.
 */
export function startNarratedVoice({
  stream,
  segment,
  now,
}: {
  stream: MediaStream;
  segment: number;
  now: () => number;
}): NarratedVoice | null {
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, {
      audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
    });
    recorder.start(AUDIO_TIMESLICE_MS);
  } catch {
    release(stream);
    return null;
  }
  const startedAt = now();

  let sink: ((chunk: NarratedVoiceChunk) => void) | null = null;
  let onFailure: (() => void) | null = null;
  const early: NarratedVoiceChunk[] = [];
  let failedEarly = false;
  let stoppedAt: number | null = null;
  let ended = false;

  function fail() {
    if (ended || stoppedAt !== null) return;
    if (onFailure) onFailure();
    else failedEarly = true;
  }

  function end() {
    ended = true;
    recorder.removeEventListener("error", fail);
    stream.getTracks().forEach((track) => {
      track.removeEventListener("ended", fail);
    });
    release(stream);
  }

  recorder.addEventListener("dataavailable", (event) => {
    const data = event.data;
    if (ended || data.size === 0) return;
    const chunk: NarratedVoiceChunk = {
      segment,
      // Whatever container the browser wrote is kept as is.
      contentType: recorder.mimeType !== "" ? recorder.mimeType : data.type,
      startedAt,
      // The last chunk arrives after the stop, which ends the segment.
      durationMs: (stoppedAt ?? now()) - startedAt,
      data,
    };
    if (sink) sink(chunk);
    else early.push(chunk);
  });
  recorder.addEventListener("error", fail);
  // A microphone unplugged or revoked mid-Recording ends its track.
  stream.getTracks().forEach((track) => {
    track.addEventListener("ended", fail);
  });

  return {
    segment,
    startedAt,
    contentType: () => recorder.mimeType,
    pipe(nextSink, nextOnFailure) {
      sink = nextSink;
      onFailure = nextOnFailure;
      early.splice(0).forEach(nextSink);
      if (failedEarly) nextOnFailure();
    },
    async stop(at) {
      if (ended) return;
      // Set now, so a track ending while the recorder finishes is no failure.
      stoppedAt = at;
      // The last `dataavailable` fires before `stop`, and only while the
      // microphone is still open: it is released after.
      if (recorder.state !== "inactive") {
        await new Promise((resolve) => {
          recorder.addEventListener("stop", resolve, { once: true });
          recorder.stop();
        });
      }
      end();
    },
    discard() {
      if (ended) return;
      end();
      if (recorder.state !== "inactive") recorder.stop();
    },
  };
}
