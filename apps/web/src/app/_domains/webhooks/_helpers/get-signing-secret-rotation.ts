import type { SigningSecretState } from "../_types/signing-secret";
import { SIGNING_SECRET_OVERLAP_MS } from "./webhook-limits";

export type SigningSecretRotation = {
  /** The current secret, kept until `replacedExpiresAt`. Null when none exists. */
  replacedId: string | null;
  replacedExpiresAt: Date;
  /** Every replaced secret, open overlap or past expiry, dropped at once. */
  deletedIds: string[];
};

/**
 * What a rotation at `now` does to an endpoint's secrets. The caller then
 * stores a new current secret. A rotation inside an open overlap drops the
 * oldest secret and restarts the 24 hours for the one just replaced, so an
 * endpoint never holds more than two secrets.
 */
export function getSigningSecretRotation(
  secrets: readonly SigningSecretState[],
  now: Date,
): SigningSecretRotation {
  const current = secrets
    .filter((secret) => secret.expiresAt === null)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];

  return {
    replacedId: current?.id ?? null,
    replacedExpiresAt: new Date(now.getTime() + SIGNING_SECRET_OVERLAP_MS),
    // A second current secret should not exist; dropping it keeps the cap of two.
    deletedIds: secrets
      .filter((secret) => secret.id !== current?.id)
      .map((secret) => secret.id),
  };
}
