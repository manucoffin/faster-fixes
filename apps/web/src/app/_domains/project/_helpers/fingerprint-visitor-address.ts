import { requireEnv } from "@/utils/environment/require-env";
import { createHmac, hkdfSync } from "node:crypto";

// Derived from the auth secret under a purpose label of its own, as the other
// keyed hashes of the Project domain are. Rotating that secret only resets
// the counters per address.
function addressKey() {
  return Buffer.from(
    hkdfSync(
      "sha256",
      requireEnv("BETTER_AUTH_SECRET", process.env.BETTER_AUTH_SECRET),
      "",
      "fasterfixes:open-origin-address",
      32,
    ),
  );
}

/**
 * What a limit per address of an Open origin is keyed by: a keyed hash of the
 * address and the Project, so no stored row holds an address in clear, and
 * one address's counters differ from one Project to the next.
 */
export function fingerprintVisitorAddress(projectId: string, address: string) {
  return createHmac("sha256", addressKey())
    .update(`${projectId}\n${address}`)
    .digest("base64url");
}
