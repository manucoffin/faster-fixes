// About 3.5 MiB for the whole request body, under the API's 4 MiB cap: the
// rest absorbs the Trail's two tails, the Feedback data and the multipart
// envelope (ADR-0029).
export const NARRATED_BODY_CEILING_BYTES = 3.5 * 1024 * 1024;
// The Trail during the Recording is kept within this budget, so the weight
// counts it whole from the start.
export const NARRATED_TRAIL_RESERVE_BYTES = 256 * 1024;
// The audio not yet handed over between two checks, and the last chunk the
// recorder writes after the stop: a few seconds of WebKit's 197 kbit/s, the
// heaviest rate an engine was measured at when it ignores the one asked for.
export const NARRATED_AUDIO_HEADROOM_BYTES = 128 * 1024;
// The time left shows in the last 15 seconds only.
const TIME_LEFT_SHOWN_MS = 15_000;

export type NarratedLimitReason = "duration" | "weight";

export type NarratedLimits = {
  /** Counts events by their compressed weight. */
  addEvents: (compressedBytes: number) => void;
  /** Counts audio as the recorder hands it over. */
  addAudio: (bytes: number) => void;
  /** The limit the Recording has reached, or `null` while it may go on. */
  reached: () => NarratedLimitReason | null;
  /** Milliseconds until the maximum duration, never below zero. */
  remainingMs: () => number;
  /**
   * Whole seconds left, rounded up, in the last 15 seconds only; `null`
   * before them.
   */
  timeLeftSeconds: () => number | null;
};

/**
 * Watches a narrated Recording against its maximum duration and the weight
 * ceiling of the request body. Knows nothing of the page, the recorder or the
 * store: it is fed byte counts and asked against an injected clock.
 *
 * The events are counted by what each batch weighs gzipped on its own, which
 * is heavier than the same events gzipped in one file at the stop: the
 * estimate errs on the heavy side, as it must.
 */
export function createNarratedLimits({
  startedAt,
  maxDurationMs,
  now,
  ceilingBytes = NARRATED_BODY_CEILING_BYTES,
  reservedBytes = NARRATED_TRAIL_RESERVE_BYTES + NARRATED_AUDIO_HEADROOM_BYTES,
}: {
  startedAt: number;
  maxDurationMs: number;
  now: () => number;
  ceilingBytes?: number;
  reservedBytes?: number;
}): NarratedLimits {
  let eventBytes = 0;
  let audioBytes = 0;

  function remainingMs() {
    return Math.max(0, startedAt + maxDurationMs - now());
  }

  return {
    addEvents(compressedBytes) {
      eventBytes += compressedBytes;
    },
    addAudio(bytes) {
      audioBytes += bytes;
    },
    reached() {
      if (remainingMs() === 0) return "duration";
      if (eventBytes + audioBytes + reservedBytes >= ceilingBytes) {
        return "weight";
      }
      return null;
    },
    remainingMs,
    timeLeftSeconds() {
      const remaining = remainingMs();
      if (remaining > TIME_LEFT_SHOWN_MS) return null;
      return Math.ceil(remaining / 1_000);
    },
  };
}

/**
 * The limits of a Recording resumed after a page load, rebuilt from what the
 * store holds: the duration runs from the original start, with the maximum
 * stored at the start, and the weight already held counts toward the one
 * ceiling. `heldEventBytes` settles with the held events' compressed weight,
 * counted once it is known.
 */
export function resumeNarratedLimits({
  held,
  heldEventBytes,
  now,
}: {
  held: {
    startedAt: number;
    maxDurationSeconds: number;
    audio: readonly { bytes: Uint8Array }[];
  };
  heldEventBytes: Promise<number>;
  now: () => number;
}): NarratedLimits {
  const limits = createNarratedLimits({
    startedAt: held.startedAt,
    maxDurationMs: held.maxDurationSeconds * 1_000,
    now,
  });
  held.audio.forEach(({ bytes }) => limits.addAudio(bytes.byteLength));
  void heldEventBytes.then(limits.addEvents, () => undefined);
  return limits;
}
