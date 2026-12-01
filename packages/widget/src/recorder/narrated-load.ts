// What the Widget does at mount with a narrated Recording the origin still
// holds. Plain data in and out: no DOM, no IndexedDB, no microphone, so every
// case is tested without a browser. It lives in the recorder file only.
import {
  NARRATED_STORE_LIFETIME_MS,
  type NarratedState,
  type StoredNarratedRecording,
} from "./narrated-store.js";

export type NarratedLoadDecision =
  | "nothing"
  | "resume"
  | "stoppedByItself"
  | "unsent"
  | "resumeUpload";

export function decideNarratedLoad({
  stored,
  now,
  isRecordingTab,
  liveElsewhere,
}: {
  /** `null` when the origin holds no Recording. */
  stored: {
    state: NarratedState;
    /** Wall-clock milliseconds. */
    startedAt: number;
    /** As stored at the start, never the current page's config. */
    maxDurationSeconds: number;
  } | null;
  /** Wall-clock milliseconds. */
  now: number;
  /** The tab's own marker says it was making this Recording. */
  isRecordingTab: boolean;
  /** Another page holds the Recording right now. */
  liveElsewhere: boolean;
}): NarratedLoadDecision {
  if (!stored) return "nothing";
  if (now - stored.startedAt >= NARRATED_STORE_LIFETIME_MS) return "nothing";
  // Checked before the tab marker: a duplicated tab copies session storage, so
  // the marker alone cannot tell the copy from the tab still recording.
  if (liveElsewhere) return "nothing";

  switch (stored.state) {
    case "recording": {
      const beforeMaximum =
        now < stored.startedAt + stored.maxDurationSeconds * 1_000;
      return isRecordingTab && beforeMaximum ? "resume" : "stoppedByItself";
    }
    case "stopped":
      return "unsent";
    case "sendRequested":
      return "resumeUpload";
  }
}

function eventTimestamp(event: unknown) {
  if (typeof event !== "object" || event === null) return null;
  const timestamp = (event as { timestamp?: unknown }).timestamp;
  return typeof timestamp === "number" ? timestamp : null;
}

/**
 * The instant a Recording that could not go on stopped: the last instant it
 * captured, the latest of its events and of the end of its audio segments,
 * never past the start plus the maximum duration, so it carries no minutes of
 * nothing.
 */
export function narratedStoppedByItselfAt({
  startedAt,
  maxDurationSeconds,
  events,
  audio,
}: Pick<StoredNarratedRecording, "startedAt" | "maxDurationSeconds"> & {
  events: readonly unknown[];
  audio: readonly { startedAt: number; durationMs: number }[];
}) {
  let lastCaptured = startedAt;
  for (const event of events) {
    const timestamp = eventTimestamp(event);
    if (timestamp !== null) lastCaptured = Math.max(lastCaptured, timestamp);
  }
  for (const segment of audio) {
    lastCaptured = Math.max(
      lastCaptured,
      segment.startedAt + segment.durationMs,
    );
  }
  return Math.min(lastCaptured, startedAt + maxDurationSeconds * 1_000);
}
