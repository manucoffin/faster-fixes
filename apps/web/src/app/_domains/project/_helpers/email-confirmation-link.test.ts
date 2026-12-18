import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  isEmailConfirmationSecretValid,
  signEmailConfirmation,
  withEmailConfirmation,
} from "./email-confirmation-link";

const PARTS = { reviewerId: "reviewer_1", pendingEmail: "marie@example.com" };

describe("Confirmation link", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("adds the secret to the page URL, and neither the address nor the Reviewer", () => {
    const url = new URL(
      withEmailConfirmation("https://app.test/feedback/f_1/s_1", PARTS),
    );

    expect(url.pathname).toBe("/feedback/f_1/s_1");
    expect(url.searchParams.get("confirm")).toBe(signEmailConfirmation(PARTS));
    expect(url.toString()).not.toContain("marie");
    expect(url.toString()).not.toContain("reviewer_1");
  });

  it("is valid for the address it was signed for only", () => {
    const secret = signEmailConfirmation(PARTS);

    expect(isEmailConfirmationSecretValid(secret, PARTS)).toBe(true);
    expect(
      isEmailConfirmationSecretValid(secret, {
        ...PARTS,
        pendingEmail: "other@example.com",
      }),
    ).toBe(false);
    expect(isEmailConfirmationSecretValid("short", PARTS)).toBe(false);
  });

  it("dies when the auth secret rotates", () => {
    const secret = signEmailConfirmation(PARTS);
    vi.stubEnv("BETTER_AUTH_SECRET", "rotated-secret");

    expect(isEmailConfirmationSecretValid(secret, PARTS)).toBe(false);
  });
});
