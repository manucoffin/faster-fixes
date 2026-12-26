import { createTokenCipher } from "@/utils/crypto/token-cipher";

// Trello keeps its own encryption key so rotating one Tracker's key never
// forces re-encrypting another's. See ADR 0003.
export const { encrypt: encryptToken, decrypt: decryptToken } =
  createTokenCipher("TRELLO_TOKEN_ENCRYPTION_KEY");
