import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildFeedbackLinkUrl,
  isFeedbackLinkSecretValid,
  signFeedbackLink,
} from "./feedback-link";

const parts = {
  feedbackId: "feedback_1",
  reviewerId: "reviewer_1",
  linkGeneration: "generation_1",
};

describe("Feedback link", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rebuilds the same secret for the same Feedback and Reviewer", () => {
    expect(signFeedbackLink(parts)).toBe(signFeedbackLink(parts));
    expect(signFeedbackLink(parts)).toMatch(/^[\w-]{43}$/);
  });

  it("accepts its own secret", () => {
    expect(isFeedbackLinkSecretValid(signFeedbackLink(parts), parts)).toBe(
      true,
    );
  });

  it.each([
    ["another Feedback", { feedbackId: "feedback_2" }],
    ["another Reviewer", { reviewerId: "reviewer_2" }],
    ["a new link generation", { linkGeneration: "generation_2" }],
  ])("refuses the secret for %s", (_, change) => {
    const secret = signFeedbackLink(parts);

    expect(isFeedbackLinkSecretValid(secret, { ...parts, ...change })).toBe(
      false,
    );
  });

  it("refuses a malformed secret", () => {
    expect(isFeedbackLinkSecretValid("", parts)).toBe(false);
    expect(isFeedbackLinkSecretValid("short", parts)).toBe(false);
  });

  it("dies when the auth secret is rotated", () => {
    const secret = signFeedbackLink(parts);

    vi.stubEnv("BETTER_AUTH_SECRET", "another-auth-secret");
    expect(isFeedbackLinkSecretValid(secret, parts)).toBe(false);
  });

  it("carries the Feedback's id and the secret in the URL", () => {
    expect(buildFeedbackLinkUrl(parts)).toMatch(
      new RegExp(`/feedback/feedback_1/${signFeedbackLink(parts)}$`),
    );
  });
});
