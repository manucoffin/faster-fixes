import { createTokenCipher } from "@/utils/crypto/token-cipher";

export const { encrypt: encryptToken, decrypt: decryptToken } =
  createTokenCipher("LINEAR_TOKEN_ENCRYPTION_KEY");
