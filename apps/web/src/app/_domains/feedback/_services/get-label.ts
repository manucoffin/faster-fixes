import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { labelReadSelect } from "./_label-name";

/** One Label of the Organization; one of another Organization is missing. */
export async function getLabel(
  { labelId, organizationId }: { labelId: string; organizationId: string },
  db: typeof prisma = prisma,
) {
  const label = await db.label.findFirst({
    where: { id: labelId, organizationId },
    select: labelReadSelect,
  });
  if (!label) {
    throw new NotFoundError("Label not found.");
  }
  return label;
}

export type GetLabelOutput = Awaited<ReturnType<typeof getLabel>>;
