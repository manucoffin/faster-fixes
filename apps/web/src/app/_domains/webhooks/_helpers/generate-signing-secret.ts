import { randomBytes } from "crypto";

import { SIGNING_SECRET_PREFIX } from "./webhook-limits";

const SIGNING_SECRET_BYTES = 32;

/** A new Signing secret: `whsec_` and 32 random bytes in base64 (ADR-0033). */
export function generateSigningSecret(): string {
  return `${SIGNING_SECRET_PREFIX}${randomBytes(SIGNING_SECRET_BYTES).toString("base64")}`;
}
