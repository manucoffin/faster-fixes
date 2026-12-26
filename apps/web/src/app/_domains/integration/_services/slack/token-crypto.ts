import { createTokenCipher } from "@/utils/crypto/token-cipher";

export const { encrypt: encryptSlackToken, decrypt: decryptSlackToken } =
  createTokenCipher("SLACK_TOKEN_ENCRYPTION_KEY");
