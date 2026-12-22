import crypto from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildReviewerLink, generateReviewerToken } from "./reviewer-link";

describe("Reviewer link", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("stores the SHA-256 hex of the token as its hash", () => {
    const { raw, hash } = generateReviewerToken();

    expect(hash).toBe(crypto.createHash("sha256").update(raw).digest("hex"));
  });

  it("never stores the token in clear", () => {
    const { raw, encrypted } = generateReviewerToken();

    expect(encrypted).not.toContain(raw);
  });

  it("rebuilds the link carrying the token, on the Project's domain", () => {
    const { raw, encrypted } = generateReviewerToken();

    expect(
      buildReviewerLink({ domain: "example.com", tokenEncrypted: encrypted }),
    ).toBe(`https://example.com?ff_token=${raw}`);
  });

  it("rebuilds the same link every time", () => {
    const { encrypted } = generateReviewerToken();
    const parts = { domain: "example.com", tokenEncrypted: encrypted };

    expect(buildReviewerLink(parts)).toBe(buildReviewerLink(parts));
  });

  it("cannot rebuild the link of a Reviewer holding a hash only", () => {
    expect(
      buildReviewerLink({ domain: "example.com", tokenEncrypted: null }),
    ).toBeNull();
  });

  it("cannot rebuild the link once the auth secret is rotated", () => {
    const { encrypted } = generateReviewerToken();
    vi.stubEnv("BETTER_AUTH_SECRET", "another-auth-secret");

    expect(
      buildReviewerLink({ domain: "example.com", tokenEncrypted: encrypted }),
    ).toBeNull();
  });

  it("treats a malformed stored value as unavailable", () => {
    expect(
      buildReviewerLink({ domain: "example.com", tokenEncrypted: "garbage" }),
    ).toBeNull();
  });
});
