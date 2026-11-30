import { describe, expect, it } from "vitest";

import {
  NARRATED_AUDIO_HEADROOM_BYTES,
  NARRATED_BODY_CEILING_BYTES,
  NARRATED_TRAIL_RESERVE_BYTES,
  createNarratedLimits,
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
