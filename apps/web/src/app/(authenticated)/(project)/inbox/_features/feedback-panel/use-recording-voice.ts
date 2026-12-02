import type { AudioMapPart } from "@/app/_domains/feedback/_helpers/remux-audio-segments";
import type { RecordingPlayerState } from "@/app/_domains/feedback/_helpers/recording-player-protocol";
import { useEffect, useRef, useState } from "react";
import {
  syncVoice,
  VOICE_READY_TIMEOUT_MS,
  voiceNotice,
  voicePositionAt,
} from "../../_helpers/recording-voice";

type UseRecordingVoiceOptions = {
  feedbackId: string;
  /** Null for an automatic Recording, which has no voice. */
  voice: { isJoined: boolean; audioMap: AudioMapPart[] } | null;
  /** The Recording's first instant on the wall clock; null when unreadable. */
  startedAt: number | null;
  /** Whether the replay can play: the voice never plays on its own. */
  isStagePlayable: boolean;
  time: number;
  state: RecordingPlayerState;
  speed: number;
};

/**
 * The narrated Recording's voice, in an audio element of the dashboard, never
 * in the player document (ADR-0023). The replay's playhead is the clock: on
 * each reading of it the voice is played, paused or set again from it, so
 * play, pause, seek and speed act on both and a stall only lets the voice
 * rejoin. It is loaded from the dashboard route only (ADR-0028).
 */
export function useRecordingVoice({
  feedbackId,
  voice,
  startedAt,
  isStagePlayable,
  time,
  state,
  speed,
}: UseRecordingVoiceOptions) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const audioMap = voice?.audioMap ?? null;
  const isPlayable =
    voice !== null &&
    voice.isJoined &&
    startedAt !== null &&
    isStagePlayable &&
    !hasFailed;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !isPlayable || !audioMap) return;
    audio.playbackRate = speed;
    // Already the default; set so a faster voice stays intelligible.
    audio.preservesPitch = true;
    const { seekToMs, isSounding } = syncVoice({
      positionMs: voicePositionAt(audioMap, startedAt + time),
      audioMs: audio.currentTime * 1000,
      isPlaying: state === "playing",
      isAudioSeeking: audio.seeking,
    });
    if (seekToMs !== null) audio.currentTime = seekToMs / 1000;
    if (isSounding && audio.paused) {
      audio.play().catch((error: unknown) => {
        if (isUnsupported(error)) setHasFailed(true);
      });
    }
    if (!isSounding && !audio.paused) audio.pause();
  }, [audioMap, isPlayable, speed, startedAt, state, time]);

  /**
   * Readies the voice at the instant play starts from. Called from the
   * press itself, so the browser lets the audio sound later; resolves once
   * the audio can play, or after a timeout, so the replay never waits on it
   * for long.
   */
  async function prepareToPlay(from: number) {
    const audio = audioRef.current;
    if (!audio || !isPlayable || !audioMap) return;
    const position = voicePositionAt(audioMap, startedAt + from);
    if (position !== null) audio.currentTime = position / 1000;
    let isPreparing = true;
    // Safari only lets an element sound later if it played within a gesture.
    audio.muted = true;
    const unlocked = audio
      .play()
      .then(() => {
        if (isPreparing) audio.pause();
      })
      .catch(() => undefined)
      .finally(() => {
        audio.muted = false;
      });
    await Promise.race([
      Promise.all([unlocked, untilPlayable(audio)]),
      new Promise((resolve) => setTimeout(resolve, VOICE_READY_TIMEOUT_MS)),
    ]);
    isPreparing = false;
  }

  const notice =
    voice && isStagePlayable && startedAt !== null
      ? voiceNotice({ isJoined: voice.isJoined, hasFailed })
      : null;

  return {
    audioRef,
    // No element at all for an automatic Recording or a missing file.
    audioSrc:
      voice?.isJoined && isStagePlayable
        ? `/api/feedback/${feedbackId}/audio`
        : null,
    onAudioError: () => setHasFailed(true),
    notice,
    prepareToPlay,
  };
}

function untilPlayable(audio: HTMLAudioElement) {
  return new Promise<void>((resolve) => {
    if (audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
      resolve();
      return;
    }
    function done() {
      audio.removeEventListener("canplay", done);
      audio.removeEventListener("error", done);
      resolve();
    }
    audio.addEventListener("canplay", done);
    audio.addEventListener("error", done);
  });
}

function isUnsupported(error: unknown) {
  return error instanceof DOMException && error.name === "NotSupportedError";
}
