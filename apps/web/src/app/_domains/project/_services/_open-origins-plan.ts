import { getOpenOriginsCeiling } from "@/server/auth/subscription";
import type { Prisma } from "@workspace/db/types";

import {
  addsOpenOrigin,
  checkOpenOriginsCeiling,
} from "../_helpers/open-origins-plan";

/**
 * Refuses Open origins the Organization's Plan does not allow, once they are
 * validated. The Plan is read only when an entry is added: removing, keeping
 * and reordering never depend on it.
 */
export async function enforceOpenOriginsPlan(
  db: Prisma.TransactionClient,
  organizationId: string,
  stored: readonly string[],
  next: readonly string[],
): Promise<void> {
  if (!addsOpenOrigin(stored, next)) return;
  const ceiling = await getOpenOriginsCeiling(organizationId, db);
  checkOpenOriginsCeiling({ stored, next, ceiling });
}
