import type { SigningSecretState } from "../_types/signing-secret";

/**
 * The Signing secrets valid at `now`: the current one, and the previous one
 * while its expiry is in the future. Newest first. The screen and the signer
 * both read validity here, so they never disagree.
 */
export function getValidSigningSecrets<T extends SigningSecretState>(
  secrets: readonly T[],
  now: Date,
): T[] {
  return secrets
    .filter(
      (secret) =>
        secret.expiresAt === null || secret.expiresAt.getTime() > now.getTime(),
    )
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
