import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fingerprintVisitorAddress } from "./fingerprint-visitor-address";

describe("fingerprintVisitorAddress", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is the same for one address and one Project", () => {
    expect(fingerprintVisitorAddress("project_1", "203.0.113.7")).toBe(
      fingerprintVisitorAddress("project_1", "203.0.113.7"),
    );
  });

  it("differs from one Project to the next", () => {
    expect(fingerprintVisitorAddress("project_1", "203.0.113.7")).not.toBe(
      fingerprintVisitorAddress("project_2", "203.0.113.7"),
    );
  });

  it("differs from one address to the next", () => {
    expect(fingerprintVisitorAddress("project_1", "203.0.113.7")).not.toBe(
      fingerprintVisitorAddress("project_1", "203.0.113.8"),
    );
  });

  it("holds neither the address nor the Project in clear", () => {
    const fingerprint = fingerprintVisitorAddress("project_1", "203.0.113.7");
    expect(fingerprint).not.toContain("203.0.113.7");
    expect(fingerprint).not.toContain("project_1");
  });

  it("depends on the auth secret", () => {
    const before = fingerprintVisitorAddress("project_1", "203.0.113.7");
    vi.stubEnv("BETTER_AUTH_SECRET", "another-auth-secret");
    expect(fingerprintVisitorAddress("project_1", "203.0.113.7")).not.toBe(
      before,
    );
  });
});
