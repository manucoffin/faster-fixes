import { prisma } from "@workspace/db";

import { readMembership } from "./_comment-writer";
import type { ListLabelsInput } from "./list-labels.schema";

/**
 * The Labels of an Organization, by name, each with the number of Feedback
 * that carry it. Any Member reads them.
 */
export async function listLabels(
  { organizationId, userId }: ListLabelsInput & { userId: string },
  db: typeof prisma = prisma,
) {
  await readMembership(db, organizationId, userId);
  const labels = await db.label.findMany({
    where: { organizationId },
    orderBy: { normalizedName: "asc" },
    select: {
      id: true,
      name: true,
      color: true,
      _count: { select: { feedbacks: true } },
    },
  });
  return labels.map(({ _count, ...label }) => ({
    ...label,
    feedbackCount: _count.feedbacks,
  }));
}

export type ListLabelsOutput = Awaited<ReturnType<typeof listLabels>>;
