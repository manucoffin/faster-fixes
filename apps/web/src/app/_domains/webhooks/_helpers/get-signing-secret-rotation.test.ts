import { describe, expect, it } from "vitest";

import type { SigningSecretState } from "../_types/signing-secret";
import { getSigningSecretRotation } from "./get-signing-secret-rotation";

const HOUR = 60 * 60 * 1000;
const t0 = new Date("2026-12-04T10:00:00Z");
const at = (hours: number) => new Date(t0.getTime() + hours * HOUR);

// Applies a rotation the way a service persists it, so the tests read the
// secrets an endpoint is left with.
function rotate(
  secrets: SigningSecretState[],
  now: Date,
  newId: string,
): SigningSecretState[] {
  const rotation = getSigningSecretRotation(secrets, now);
  return [
    ...secrets
      .filter((secret) => !rotation.deletedIds.includes(secret.id))
      .map((secret) =>
        secret.id === rotation.replacedId
          ? { ...secret, expiresAt: rotation.replacedExpiresAt }
          : secret,
      ),
    { id: newId, createdAt: now, expiresAt: null },
  ];
}

describe("getSigningSecretRotation", () => {
  it("keeps the replaced secret valid for 24 hours and adds a new current one", () => {
    const secrets = rotate(
      [{ id: "a", createdAt: t0, expiresAt: null }],
      at(1),
      "b",
    );

    expect(secrets).toEqual([
      { id: "a", createdAt: t0, expiresAt: at(25) },
      { id: "b", createdAt: at(1), expiresAt: null },
    ]);
  });

  it("drops the oldest secret and restarts the 24 hours on a second rotation inside the overlap", () => {
    const first = rotate(
      [{ id: "a", createdAt: t0, expiresAt: null }],
      at(1),
      "b",
    );
    const second = rotate(first, at(3), "c");

    expect(second).toEqual([
      { id: "b", createdAt: at(1), expiresAt: at(27) },
      { id: "c", createdAt: at(3), expiresAt: null },
    ]);
  });

  it("removes a previous secret past its expiry", () => {
    const secrets = rotate(
      [
        { id: "a", createdAt: t0, expiresAt: at(24) },
        { id: "b", createdAt: at(0.5), expiresAt: null },
      ],
      at(48),
      "c",
    );

    expect(secrets.map((secret) => secret.id)).toEqual(["b", "c"]);
  });

  it("replaces nothing when the endpoint has no current secret", () => {
    expect(getSigningSecretRotation([], at(1))).toEqual({
      replacedId: null,
      replacedExpiresAt: at(25),
      deletedIds: [],
    });
  });
});
