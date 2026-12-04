import { describe, expect, it } from "vitest";

import { getSigningSecretExpiry } from "./get-signing-secret-expiry";

const HOUR = 60 * 60 * 1000;
const t0 = new Date("2026-12-04T10:00:00Z");
const at = (hours: number) => new Date(t0.getTime() + hours * HOUR);

const current = { id: "b", createdAt: at(1), expiresAt: null };

describe("getSigningSecretExpiry", () => {
  it("drops the previous secret during an overlap, leaving the current one", () => {
    const previous = { id: "a", createdAt: t0, expiresAt: at(25) };

    expect(getSigningSecretExpiry([previous, current], at(2))).toEqual({
      deletedIds: ["a"],
    });
  });

  it("is refused when the endpoint has a single secret", () => {
    expect(getSigningSecretExpiry([current], at(2))).toBeNull();
  });

  it("is refused once the previous secret has expired", () => {
    const previous = { id: "a", createdAt: t0, expiresAt: at(25) };

    expect(getSigningSecretExpiry([previous, current], at(25))).toBeNull();
  });
});
