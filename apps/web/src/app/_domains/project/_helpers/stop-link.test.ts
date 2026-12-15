import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildStopLink,
  isStopLinkSecretValid,
  signStopLink,
} from "./stop-link";

describe("Stop link", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("holds the Reviewer's id and its secret, nothing else", () => {
    const { url } = buildStopLink("reviewer_1");

    expect(url).toMatch(
      new RegExp(`/stop/reviewer_1/${signStopLink("reviewer_1")}$`),
    );
  });

  it("gives the one-click unsubscribe headers for that URL", () => {
    const { url, headers } = buildStopLink("reviewer_1");

    expect(headers).toEqual({
      "List-Unsubscribe": `<${url}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });

  it("accepts its own secret only", () => {
    expect(
      isStopLinkSecretValid("reviewer_1", signStopLink("reviewer_1")),
    ).toBe(true);
    expect(
      isStopLinkSecretValid("reviewer_1", signStopLink("reviewer_2")),
    ).toBe(false);
    expect(isStopLinkSecretValid("reviewer_1", "short")).toBe(false);
  });

  it("dies when the authentication secret rotates", () => {
    const secret = signStopLink("reviewer_1");

    vi.stubEnv("BETTER_AUTH_SECRET", "rotated-secret");

    expect(isStopLinkSecretValid("reviewer_1", secret)).toBe(false);
  });
});
