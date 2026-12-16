import { afterEach, describe, expect, it, vi } from "vitest";
import { isApiV1Enabled } from "./is-api-v1-enabled";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("isApiV1Enabled", () => {
  it("keeps v1 on while the variable is unset", () => {
    vi.stubEnv("API_V1_ENABLED", undefined);

    expect(isApiV1Enabled()).toBe(true);
  });

  it("turns v1 off when the variable is false", () => {
    vi.stubEnv("API_V1_ENABLED", "false");

    expect(isApiV1Enabled()).toBe(false);
  });

  it.each(["true", "", "0", "FALSE", "no"])(
    "keeps v1 on for any other value, such as %j",
    (value) => {
      vi.stubEnv("API_V1_ENABLED", value);

      expect(isApiV1Enabled()).toBe(true);
    },
  );
});
