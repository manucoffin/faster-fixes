import type { prisma } from "@workspace/db";

import { toLabelNameKey } from "../_helpers/feedback-label";

/**
 * The Label of the Organization that already has this name, whatever its case
 * and spaces, other than `exceptLabelId`; `null` when the name is free.
 */
export async function findLabelTakingName(
  db: typeof prisma,
  organizationId: string,
  name: string,
  exceptLabelId?: string,
) {
  return db.label.findFirst({
    where: {
      organizationId,
      normalizedName: toLabelNameKey(name),
      ...(exceptLabelId ? { id: { not: exceptLabelId } } : {}),
    },
    select: { id: true, name: true },
  });
}

/** A Label as every caller reads it. */
export const labelReadSelect = {
  id: true,
  name: true,
  color: true,
  createdAt: true,
  updatedAt: true,
} as const;
