import { afterEach, describe, expect, it, vi } from "vitest";
import { isWebhooksConfigured } from "./signing-secret-crypto";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("isWebhooksConfigured", () => {
  it("answers true for a 32 byte hex key", () => {
    vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "ab".repeat(32));
    expect(isWebhooksConfigured()).toBe(true);
  });

  it("answers false when the key is unset", () => {
    vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "");
    expect(isWebhooksConfigured()).toBe(false);
  });

  it("answers false for a key of the wrong length", () => {
    vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "ab".repeat(16));
    expect(isWebhooksConfigured()).toBe(false);
  });
});
