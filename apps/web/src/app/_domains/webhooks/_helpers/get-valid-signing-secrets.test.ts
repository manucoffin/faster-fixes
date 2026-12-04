import { describe, expect, it } from "vitest";

import { getValidSigningSecrets } from "./get-valid-signing-secrets";

const HOUR = 60 * 60 * 1000;
const t0 = new Date("2026-12-04T10:00:00Z");
const at = (hours: number) => new Date(t0.getTime() + hours * HOUR);

const previous = { id: "a", createdAt: t0, expiresAt: at(25) };
const current = { id: "b", createdAt: at(1), expiresAt: null };

describe("getValidSigningSecrets", () => {
  it("returns the current secret alone outside an overlap", () => {
    expect(getValidSigningSecrets([current], at(2))).toEqual([current]);
  });

  it("includes the previous secret before its expiry, newest first", () => {
    expect(getValidSigningSecrets([previous, current], at(24))).toEqual([
      current,
      previous,
    ]);
  });

  it("excludes the previous secret from its expiry on", () => {
    expect(getValidSigningSecrets([previous, current], at(25))).toEqual([
      current,
    ]);
  });

  it("keeps the fields of the rows it is given", () => {
    const stored = { ...current, secretEncrypted: "payload" };

    expect(getValidSigningSecrets([stored], at(2))[0]?.secretEncrypted).toBe(
      "payload",
    );
  });
});
