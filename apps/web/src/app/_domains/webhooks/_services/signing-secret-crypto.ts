import {
  decryptWithKey,
  encryptWithKey,
  loadHexKeyFromEnv,
} from "@/utils/crypto/aes-gcm";

const KEY_ENV_VAR = "WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY";

export type SigningSecretCipher = {
  encrypt: (plain: string) => string;
  decrypt: (payload: string) => string;
};

// The key is read on every call, never at module load, so an instance without
// it boots, on the cloud too (ADR-0033). Unlike the Tracker token cipher.
const loadKey = () => loadHexKeyFromEnv(KEY_ENV_VAR);

/**
 * Encrypts Signing secrets at rest (AES-256-GCM, ADR-0003). Throws on use while
 * the key is missing or invalid: check `isWebhooksConfigured` first.
 */
export const signingSecretCipher: SigningSecretCipher = {
  encrypt: (plain) => encryptWithKey(plain, loadKey()),
  decrypt: (payload) => decryptWithKey(payload, loadKey()),
};

/**
 * Whether webhooks are configured on this instance: the Signing secret
 * encryption key is set and valid.
 */
export function isWebhooksConfigured(): boolean {
  try {
    loadKey();
    return true;
  } catch {
    return false;
  }
}
