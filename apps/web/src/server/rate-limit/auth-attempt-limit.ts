import "server-only";

import { requireEnv } from "@/utils/environment/require-env";
import { createHmac, hkdfSync } from "node:crypto";

import {
  checkRateLimit,
  type RateLimitAction,
  type RateLimitResult,
} from "./check-rate-limit";
import { readClientAddress } from "./read-client-address";

/**
 * What a caller with no session attempts through a tRPC procedure that calls
 * Better Auth on the server. `email` is asking for a password reset or a
 * verification email.
 */
export type AuthAttempt = "sign-in" | "sign-up" | "email" | "reset-password";

const COUNTERS = {
  "sign-in": { address: "auth:sign-in", email: "auth:sign-in:email" },
  "sign-up": { address: "auth:sign-up", email: null },
  email: { address: "auth:email", email: null },
  "reset-password": { address: "auth:reset-password", email: null },
} as const satisfies Record<
  AuthAttempt,
  { address: RateLimitAction; email: RateLimitAction | null }
>;

// As Better Auth does: callers no header names share one counter, so a proxy
// that forwards no address leaves the limit in place instead of open.
const UNKNOWN_ADDRESS = "unknown-address";

// Derived from the auth secret under a purpose label of its own. Rotating
// that secret only resets the counters.
function fingerprintKey() {
  return Buffer.from(
    hkdfSync(
      "sha256",
      requireEnv("BETTER_AUTH_SECRET", process.env.BETTER_AUTH_SECRET),
      "",
      "fasterfixes:auth-attempt",
      32,
    ),
  );
}

// No stored row holds an address or an email address in clear.
function fingerprint(kind: "address" | "email", value: string) {
  return createHmac("sha256", fingerprintKey())
    .update(`${kind}\n${value}`)
    .digest("base64url");
}

/**
 * Charges an auth attempt to the caller's address, then, for a sign-in, to the
 * email address it names. An attempt the address refuses leaves the email
 * address's counter alone, so one refused caller cannot use it up. The result
 * is the refusing counter's, or the last one charged.
 */
export async function chargeAuthAttempt(
  attempt: AuthAttempt,
  { headers, email }: { headers: Headers; email?: string },
): Promise<RateLimitResult> {
  const { address: addressAction, email: emailAction } = COUNTERS[attempt];

  const perAddress = await checkRateLimit(
    fingerprint("address", readClientAddress(headers) ?? UNKNOWN_ADDRESS),
    addressAction,
  );
  if (!perAddress.allowed || !emailAction || email === undefined) {
    return perAddress;
  }

  // As Better Auth looks an account up: case does not make another account.
  return checkRateLimit(
    fingerprint("email", email.trim().toLowerCase()),
    emailAction,
  );
}
