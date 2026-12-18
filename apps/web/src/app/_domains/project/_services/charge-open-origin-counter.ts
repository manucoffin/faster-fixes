import {
  checkRateLimit,
  type RateLimitAction,
} from "@/server/rate-limit/check-rate-limit";
import { readClientAddress } from "@/server/rate-limit/read-client-address";

import { fingerprintVisitorAddress } from "../_helpers/fingerprint-visitor-address";

/**
 * What a visitor or a browser-held token does on an Open origin: a read, a
 * submission (what `submit` counts for an invited Reviewer), or a Reviewer
 * creation.
 */
export type OpenOriginCounter = "read" | "submit" | "create";

const COUNTERS = {
  read: { address: null, project: "open:read" },
  submit: { address: "open:submit:address", project: "open:submit" },
  create: { address: "open:create:address", project: "open:create" },
} as const satisfies Record<
  OpenOriginCounter,
  { address: RateLimitAction | null; project: RateLimitAction }
>;

/**
 * Charges an Open origin's counters, which invited Reviewers never touch:
 * first the one per address, when the request carries an address, then the
 * Project's. A request the address refuses leaves the Project's budget alone.
 * `false` when either is past its ceiling.
 */
export async function chargeOpenOriginCounter(
  counter: OpenOriginCounter,
  { headers, projectId }: { headers: Headers; projectId: string },
): Promise<boolean> {
  const { address: addressAction, project: projectAction } = COUNTERS[counter];

  const address = addressAction ? readClientAddress(headers) : null;
  if (addressAction && address) {
    const perAddress = await checkRateLimit(
      fingerprintVisitorAddress(projectId, address),
      addressAction,
    );
    if (!perAddress.allowed) return false;
  }

  const perProject = await checkRateLimit(projectId, projectAction);
  return perProject.allowed;
}
