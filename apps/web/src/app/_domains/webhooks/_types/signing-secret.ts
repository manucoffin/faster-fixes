/**
 * What the Signing secret rules read of a stored secret. `expiresAt` is null
 * for the current secret and set on a replaced one.
 */
export type SigningSecretState = {
  id: string;
  createdAt: Date;
  expiresAt: Date | null;
};
