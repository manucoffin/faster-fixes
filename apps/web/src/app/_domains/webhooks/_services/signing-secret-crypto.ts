import { loadHexKeyFromEnv } from "@/utils/crypto/aes-gcm";

const KEY_ENV_VAR = "WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY";

/**
 * Whether webhooks are configured on this instance: the Signing secret
 * encryption key is set and valid. Read on every call, never at module load,
 * so an instance without the key boots, on the cloud too.
 */
export function isWebhooksConfigured(): boolean {
  try {
    loadHexKeyFromEnv(KEY_ENV_VAR);
    return true;
  } catch {
    return false;
  }
}
