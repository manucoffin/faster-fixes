import type { AudioMapPart } from "@/app/_domains/feedback/_helpers/remux-audio-segments";

/** How far the voice may run from the replay before it is set again. */
export const VOICE_DRIFT_THRESHOLD_MS = 150;

/** How long pressing play waits for the voice before the replay starts alone. */
export const VOICE_READY_TIMEOUT_MS = 5_000;

/**
 * Where the joined audio file is at an instant of the Recording's wall clock,
 * in milliseconds into the file, or `null` where nothing was recorded: before
 * the first part, after the last, and between two parts, where a page load
 * left a gap the file does not hold.
 */
export function voicePositionAt(
  audioMap: readonly AudioMapPart[],
  instant: number,
): number | null {
  for (const part of audioMap) {
    const intoPart = instant - part.startedAt;
    if (intoPart >= 0 && intoPart < part.durationMs) {
      return part.offsetMs + intoPart;
    }
  }
  return null;
}

/** Whether the voice has run far enough from the replay to be set again. */
export function isVoiceDrifted(
  positionMs: number,
  audioMs: number,
  thresholdMs: number = VOICE_DRIFT_THRESHOLD_MS,
): boolean {
  return Math.abs(positionMs - audioMs) > thresholdMs;
}

/**
 * What the audio element does for one reading of the replay's playhead: the
 * replay is the clock and the voice follows it. It sounds only while the
 * replay plays over a recorded part, and is set again when it has drifted.
 * While it plays and is already seeking, a new seek would only restart its
 * buffering, so it is left to rejoin.
 */
export function syncVoice({
  positionMs,
  audioMs,
  isPlaying,
  isAudioSeeking,
}: {
  /** Where the voice should be, from `voicePositionAt`. */
  positionMs: number | null;
  audioMs: number;
  isPlaying: boolean;
  isAudioSeeking: boolean;
}): { seekToMs: number | null; isSounding: boolean } {
  if (positionMs === null) return { seekToMs: null, isSounding: false };
  const mustSeek =
    isVoiceDrifted(positionMs, audioMs) && !(isPlaying && isAudioSeeking);
  return { seekToMs: mustSeek ? positionMs : null, isSounding: isPlaying };
}

/** Why a narrated Recording plays in silence, or `null` when it does not. */
export type VoiceNotice = "not-joined" | "not-playable";

export function voiceNotice({
  isJoined,
  hasFailed,
}: {
  isJoined: boolean;
  /** Whether the browser could not load or play the joined file. */
  hasFailed: boolean;
}): VoiceNotice | null {
  if (!isJoined) return "not-joined";
  return hasFailed ? "not-playable" : null;
}

export const VOICE_NOTICE_TEXT: Record<VoiceNotice, string> = {
  "not-joined": "The voice is not available yet.",
  "not-playable": "The voice cannot be played in this browser.",
};
