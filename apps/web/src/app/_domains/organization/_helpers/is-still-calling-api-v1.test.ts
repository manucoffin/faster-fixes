import { describe, expect, it } from "vitest";
import { isStillCallingApiV1 } from "./is-still-calling-api-v1";

const now = new Date("2027-04-12T12:00:00Z");

function token(overrides: Partial<Parameters<typeof isStillCallingApiV1>[0]>) {
  return {
    revokedAt: null,
    isActive: true,
    expiresAt: null,
    lastV1CallAt: new Date("2027-04-01T09:00:00Z"),
    ...overrides,
  };
}

describe("isStillCallingApiV1", () => {
  it("is true for an active token that called v1 recently", () => {
    expect(isStillCallingApiV1(token({}), now)).toBe(true);
  });

  it("is false for a token that never called v1", () => {
    expect(isStillCallingApiV1(token({ lastV1CallAt: null }), now)).toBe(false);
  });

  it("is still true for a call exactly 90 days ago", () => {
    expect(
      isStillCallingApiV1(
        token({ lastV1CallAt: new Date("2027-01-12T12:00:00Z") }),
        now,
      ),
    ).toBe(true);
  });

  it("is false once the last v1 call is more than 90 days old", () => {
    expect(
      isStillCallingApiV1(
        token({ lastV1CallAt: new Date("2027-01-12T11:59:59Z") }),
        now,
      ),
    ).toBe(false);
  });

  it("is false for a revoked token, even with a recent call", () => {
    expect(
      isStillCallingApiV1(
        token({ revokedAt: new Date("2027-04-10T00:00:00Z"), isActive: false }),
        now,
      ),
    ).toBe(false);
  });

  it("is false for an expired token, even with a recent call", () => {
    expect(
      isStillCallingApiV1(
        token({ expiresAt: new Date("2027-04-11T00:00:00Z") }),
        now,
      ),
    ).toBe(false);
  });
});
