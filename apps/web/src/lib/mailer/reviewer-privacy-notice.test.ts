import { afterEach, describe, expect, it, vi } from "vitest";
import { getReviewerPrivacyNoticeUrl } from "./reviewer-privacy-notice";

const APP_URL = "https://app.example.com";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getReviewerPrivacyNoticeUrl", () => {
  it("points to the Reviewers' section of the privacy policy on the cloud", () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.stubEnv("REVIEWER_PRIVACY_NOTICE_URL", "https://ignored.example.com");
    expect(getReviewerPrivacyNoticeUrl(APP_URL)).toBe(
      "https://app.example.com/privacy-policy#people-invited-to-give-feedback",
    );
  });

  it("points to the configured notice on a self-hosted instance", () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    vi.stubEnv(
      "REVIEWER_PRIVACY_NOTICE_URL",
      " https://agency.example.com/privacy ",
    );
    expect(getReviewerPrivacyNoticeUrl(APP_URL)).toBe(
      "https://agency.example.com/privacy",
    );
  });

  it("points to the built-in notice when none is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    vi.stubEnv("REVIEWER_PRIVACY_NOTICE_URL", "");
    expect(getReviewerPrivacyNoticeUrl(APP_URL)).toBe(
      "https://app.example.com/privacy-notice",
    );
  });
});
