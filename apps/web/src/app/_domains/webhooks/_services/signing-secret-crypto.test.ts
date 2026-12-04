import { afterEach, describe, expect, it, vi } from "vitest";

const KEY_ENV_VAR = "WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

// Imported fresh so each test observes what happens at module load.
const loadModule = () => import("./signing-secret-crypto");

describe("signingSecretCipher", () => {
  it("round-trips a secret through encrypt and decrypt", async () => {
    vi.stubEnv(KEY_ENV_VAR, "ab".repeat(32));
    const { signingSecretCipher } = await loadModule();

    const payload = signingSecretCipher.encrypt("whsec_secret");

    expect(payload).not.toContain("whsec_secret");
    expect(signingSecretCipher.decrypt(payload)).toBe("whsec_secret");
  });

  it("rejects a payload encrypted under a different key", async () => {
    vi.stubEnv(KEY_ENV_VAR, "ab".repeat(32));
    const { signingSecretCipher } = await loadModule();
    const payload = signingSecretCipher.encrypt("whsec_secret");

    vi.stubEnv(KEY_ENV_VAR, "cd".repeat(32));
    expect(() => signingSecretCipher.decrypt(payload)).toThrow();
  });

  it("loads without the key on the cloud, and throws only on use", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.stubEnv(KEY_ENV_VAR, "");

    const { signingSecretCipher } = await loadModule();

    expect(() => signingSecretCipher.encrypt("whsec_secret")).toThrow(
      `${KEY_ENV_VAR} is not set`,
    );
  });
});

describe("isWebhooksConfigured", () => {
  it("answers true for a 32 byte hex key", async () => {
    vi.stubEnv(KEY_ENV_VAR, "ab".repeat(32));
    expect((await loadModule()).isWebhooksConfigured()).toBe(true);
  });

  it("answers false when the key is unset", async () => {
    vi.stubEnv(KEY_ENV_VAR, "");
    expect((await loadModule()).isWebhooksConfigured()).toBe(false);
  });

  it("answers false for a key of the wrong length", async () => {
    vi.stubEnv(KEY_ENV_VAR, "ab".repeat(16));
    expect((await loadModule()).isWebhooksConfigured()).toBe(false);
  });
});
