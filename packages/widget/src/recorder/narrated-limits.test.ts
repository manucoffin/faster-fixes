import { describe, expect, it } from "vitest";

import {
  NARRATED_AUDIO_HEADROOM_BYTES,
  NARRATED_BODY_CEILING_BYTES,
  NARRATED_TRAIL_RESERVE_BYTES,
  createNarratedLimits,
  resumeNarratedLimits,
} from "./narrated-limits.js";

function limits(maxDurationMs = 300_000) {
  let clock = 1_000;
  const watched = createNarratedLimits({
    startedAt: 1_000,
    maxDurationMs,
    now: () => clock,
  });
  return {
    watched,
    advance(ms: number) {
      clock += ms;
    },
  };
}

describe("createNarratedLimits", () => {
  it("goes on before the maximum duration", () => {
    const { watched, advance } = limits(60_000);
    advance(59_999);
    expect(watched.reached()).toBeNull();
    expect(watched.remainingMs()).toBe(1);
  });

  it("stops at the maximum duration", () => {
    const { watched, advance } = limits(60_000);
    advance(60_000);
    expect(watched.reached()).toBe("duration");
    advance(5_000);
    expect(watched.reached()).toBe("duration");
    expect(watched.remainingMs()).toBe(0);
  });

  it("stops at the weight ceiling, counting events, audio and the Trail's reserve", () => {
    const { watched } = limits();
    const room =
      NARRATED_BODY_CEILING_BYTES -
      NARRATED_TRAIL_RESERVE_BYTES -
      NARRATED_AUDIO_HEADROOM_BYTES;
    watched.addEvents(room / 2);
    watched.addAudio(room / 2 - 1);
    expect(watched.reached()).toBeNull();
    watched.addAudio(1);
    expect(watched.reached()).toBe("weight");
  });

  it("stops on the events alone", () => {
    const { watched } = limits();
    watched.addEvents(NARRATED_BODY_CEILING_BYTES);
    expect(watched.reached()).toBe("weight");
  });

  it("names the duration when both limits are reached", () => {
    const { watched, advance } = limits(10_000);
    watched.addAudio(NARRATED_BODY_CEILING_BYTES);
    advance(10_000);
    expect(watched.reached()).toBe("duration");
  });

  it("shows the time left only in the last 15 seconds", () => {
    const { watched, advance } = limits(60_000);
    expect(watched.timeLeftSeconds()).toBeNull();
    advance(44_999);
    expect(watched.timeLeftSeconds()).toBeNull();
    advance(1);
    expect(watched.timeLeftSeconds()).toBe(15);
    advance(500);
    expect(watched.timeLeftSeconds()).toBe(15);
    advance(500);
    expect(watched.timeLeftSeconds()).toBe(14);
    advance(14_000);
    expect(watched.timeLeftSeconds()).toBe(0);
  });

  it("shows the time left from the start when the maximum is 15 seconds or less", () => {
    const { watched } = limits(10_000);
    expect(watched.timeLeftSeconds()).toBe(10);
  });
});

describe("resumeNarratedLimits", () => {
  const room =
    NARRATED_BODY_CEILING_BYTES -
    NARRATED_TRAIL_RESERVE_BYTES -
    NARRATED_AUDIO_HEADROOM_BYTES;

  function resumed({
    audio = [] as number[],
    eventBytes = 0,
    clock = 1_000,
    maxDurationSeconds = 60,
  }) {
    let now = clock;
    const watched = resumeNarratedLimits({
      held: {
        startedAt: 1_000,
        maxDurationSeconds,
        audio: audio.map((size) => ({ bytes: new Uint8Array(size) })),
      },
      heldEventBytes: Promise.resolve(eventBytes),
      now: () => now,
    });
    return {
      watched,
      advance(ms: number) {
        now += ms;
      },
    };
  }

  it("runs the duration from the original start, with the stored maximum", () => {
    // Resumed 50 seconds after a start whose maximum was 60 seconds.
    const { watched, advance } = resumed({ clock: 51_000 });
    expect(watched.remainingMs()).toBe(10_000);
    expect(watched.timeLeftSeconds()).toBe(10);
    advance(9_999);
    expect(watched.reached()).toBeNull();
    advance(1);
    expect(watched.reached()).toBe("duration");
  });

  it("stops at once when the maximum passed before the resume", () => {
    const { watched } = resumed({ clock: 70_000 });
    expect(watched.reached()).toBe("duration");
  });

  it("counts the audio every earlier page left", () => {
    const { watched } = resumed({ audio: [room / 2, room / 2 - 1] });
    expect(watched.reached()).toBeNull();
    watched.addAudio(1);
    expect(watched.reached()).toBe("weight");
  });

  it("counts the events already held once they are weighed", async () => {
    const { watched } = resumed({ audio: [room / 2], eventBytes: room / 2 });
    await Promise.resolve();
    expect(watched.reached()).toBe("weight");
  });

  it("goes on with what the new page adds, against one ceiling", async () => {
    const { watched } = resumed({ audio: [room / 4], eventBytes: room / 4 });
    await Promise.resolve();
    watched.addEvents(room / 4);
    watched.addAudio(room / 4 - 1);
    expect(watched.reached()).toBeNull();
    watched.addEvents(1);
    expect(watched.reached()).toBe("weight");
  });
});
