import { describe, expect, it } from "vitest";

import { isMicrophoneBlocked } from "./microphone-policy.js";

function policy(allowed: string[]) {
  return { allowsFeature: (feature: string) => allowed.includes(feature) };
}

describe("isMicrophoneBlocked", () => {
  it("is blocked when the policy denies the microphone", () => {
    expect(isMicrophoneBlocked({ featurePolicy: policy(["camera"]) })).toBe(
      true,
    );
    expect(isMicrophoneBlocked({ permissionsPolicy: policy([]) })).toBe(true);
  });

  it("is not blocked when the policy allows the microphone", () => {
    expect(isMicrophoneBlocked({ featurePolicy: policy(["microphone"]) })).toBe(
      false,
    );
  });

  it("reads the standard name before the older one", () => {
    expect(
      isMicrophoneBlocked({
        permissionsPolicy: policy(["microphone"]),
        featurePolicy: policy([]),
      }),
    ).toBe(false);
  });

  it("is not blocked when the browser exposes no policy", () => {
    expect(isMicrophoneBlocked({})).toBe(false);
  });

  it("is not blocked when reading the policy throws", () => {
    expect(
      isMicrophoneBlocked({
        featurePolicy: {
          allowsFeature: () => {
            throw new Error("unsupported");
          },
        },
      }),
    ).toBe(false);
  });
});
