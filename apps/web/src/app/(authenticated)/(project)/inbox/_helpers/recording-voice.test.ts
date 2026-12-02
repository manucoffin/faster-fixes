import { describe, expect, it } from "vitest";
import {
  isVoiceDrifted,
  syncVoice,
  VOICE_NOTICE_TEXT,
  voiceNotice,
  voicePositionAt,
} from "./recording-voice";

const START = 1_794_400_000_000;

describe("voicePositionAt", () => {
  const onePart = [{ offsetMs: 0, startedAt: START + 200, durationMs: 4_000 }];
  // A page load left 1.6 s unrecorded between the two parts.
  const twoParts = [
    { offsetMs: 0, startedAt: START, durationMs: 2_000 },
    { offsetMs: 2_000, startedAt: START + 3_600, durationMs: 3_000 },
  ];

  it("is the time into the part inside one part", () => {
    expect(voicePositionAt(onePart, START + 200)).toBe(0);
    expect(voicePositionAt(onePart, START + 1_700)).toBe(1_500);
  });

  it("adds the part's offset in the file inside a later part", () => {
    expect(voicePositionAt(twoParts, START + 1_000)).toBe(1_000);
    expect(voicePositionAt(twoParts, START + 3_600)).toBe(2_000);
    expect(voicePositionAt(twoParts, START + 5_100)).toBe(3_500);
  });

  it("is silent inside a page-load gap", () => {
    expect(voicePositionAt(twoParts, START + 2_000)).toBeNull();
    expect(voicePositionAt(twoParts, START + 3_599)).toBeNull();
  });

  it("is silent before the first part", () => {
    expect(voicePositionAt(onePart, START)).toBeNull();
    expect(voicePositionAt(onePart, START + 199)).toBeNull();
  });

  it("is silent after the last part", () => {
    expect(voicePositionAt(onePart, START + 4_200)).toBeNull();
    expect(voicePositionAt(twoParts, START + 9_000)).toBeNull();
  });

  it("is silent with no part", () => {
    expect(voicePositionAt([], START)).toBeNull();
  });
});

describe("isVoiceDrifted", () => {
  it("holds at the threshold and below", () => {
    expect(isVoiceDrifted(1_000, 1_000)).toBe(false);
    expect(isVoiceDrifted(1_000, 1_149)).toBe(false);
    expect(isVoiceDrifted(1_000, 1_150)).toBe(false);
    expect(isVoiceDrifted(1_000, 850)).toBe(false);
  });

  it("drifts past the threshold, ahead or behind", () => {
    expect(isVoiceDrifted(1_000, 1_151)).toBe(true);
    expect(isVoiceDrifted(1_000, 849)).toBe(true);
  });

  it("takes another threshold", () => {
    expect(isVoiceDrifted(1_000, 1_100, 50)).toBe(true);
  });
});

describe("syncVoice", () => {
  const reading = {
    positionMs: 1_000 as number | null,
    audioMs: 1_000,
    isPlaying: true,
    isAudioSeeking: false,
  };

  it("sounds in step while the replay plays over a part", () => {
    expect(syncVoice(reading)).toEqual({ seekToMs: null, isSounding: true });
  });

  it("is set again from the playhead when it drifts", () => {
    expect(syncVoice({ ...reading, audioMs: 1_400 })).toEqual({
      seekToMs: 1_000,
      isSounding: true,
    });
  });

  it("is left to rejoin while it is already seeking", () => {
    expect(
      syncVoice({ ...reading, audioMs: 1_400, isAudioSeeking: true }),
    ).toEqual({ seekToMs: null, isSounding: true });
  });

  it("follows a seek while paused, in silence", () => {
    expect(
      syncVoice({
        ...reading,
        audioMs: 0,
        isPlaying: false,
        isAudioSeeking: true,
      }),
    ).toEqual({ seekToMs: 1_000, isSounding: false });
  });

  it("is silent where nothing was recorded", () => {
    expect(syncVoice({ ...reading, positionMs: null })).toEqual({
      seekToMs: null,
      isSounding: false,
    });
  });
});

describe("voiceNotice", () => {
  it("says the voice is not available while there is no joined file", () => {
    const notice = voiceNotice({ isJoined: false, hasFailed: false });

    expect(notice).toBe("not-joined");
    expect(VOICE_NOTICE_TEXT["not-joined"]).toBe(
      "The voice is not available yet.",
    );
  });

  it("says the browser cannot play a file it failed on", () => {
    const notice = voiceNotice({ isJoined: true, hasFailed: true });

    expect(notice).toBe("not-playable");
    expect(VOICE_NOTICE_TEXT["not-playable"]).toBe(
      "The voice cannot be played in this browser.",
    );
  });

  it("says nothing when the voice plays", () => {
    expect(voiceNotice({ isJoined: true, hasFailed: false })).toBeNull();
  });
});
