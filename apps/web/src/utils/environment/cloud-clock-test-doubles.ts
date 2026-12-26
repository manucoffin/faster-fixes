import { afterEach, beforeEach, vi } from "vitest";

/** Runs every test of the current suite on the cloud, with the date frozen at `now`. */
export function registerCloudClock(now: Date) {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.useFakeTimers({ now, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });
}
