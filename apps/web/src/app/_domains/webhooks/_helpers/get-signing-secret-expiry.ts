import type { SigningSecretState } from "../_types/signing-secret";

/**
 * The secrets "Expire it now" drops at `now`: every replaced one. Null when no
 * overlap is open, which the caller answers as a refusal.
 */
export function getSigningSecretExpiry(
  secrets: readonly SigningSecretState[],
  now: Date,
): { deletedIds: string[] } | null {
  const replaced = secrets.filter((secret) => secret.expiresAt !== null);
  const overlapOpen = replaced.some(
    (secret) =>
      secret.expiresAt !== null && secret.expiresAt.getTime() > now.getTime(),
  );
  if (!overlapOpen) return null;
  return { deletedIds: replaced.map((secret) => secret.id) };
}
