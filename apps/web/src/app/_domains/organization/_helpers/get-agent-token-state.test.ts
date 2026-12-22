import { describe, expect, it } from "vitest";
import { getAgentTokenState } from "./get-agent-token-state";

const now = new Date("2026-12-14T12:00:00Z");

describe("getAgentTokenState", () => {
  it("is active without an expiry", () => {
    expect(
      getAgentTokenState(
        { revokedAt: null, isActive: true, expiresAt: null },
        now,
      ),
    ).toBe("active");
  });

  it("is active before its expiry", () => {
    expect(
      getAgentTokenState(
        {
          revokedAt: null,
          isActive: true,
          expiresAt: new Date("2026-12-15T00:00:00Z"),
        },
        now,
      ),
    ).toBe("active");
  });

  it("is expired from its expiry on", () => {
    expect(
      getAgentTokenState(
        { revokedAt: null, isActive: true, expiresAt: now },
        now,
      ),
    ).toBe("expired");
  });

  it("is revoked once revoked, even past its expiry", () => {
    expect(
      getAgentTokenState(
        {
          revokedAt: new Date("2026-12-01T00:00:00Z"),
          isActive: false,
          expiresAt: new Date("2026-12-10T00:00:00Z"),
        },
        now,
      ),
    ).toBe("revoked");
  });
});
