import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import {
  activityEntryReadSelect,
  toActivityEntryReads,
} from "./_activity-read";

type SortDirection = "asc" | "desc";

/** Where the previous page stopped: the last row's instant and id. */
type ActivityListPosition = { value: Date; id: string };

type ListActivityInput = {
  /** The Projects the caller may read: the list's whole scope. */
  projectIds: string[];
  organizationId: string;
  direction: SortDirection;
  /** `null` for the first page. */
  after: ActivityListPosition | null;
  limit: number;
};

/**
 * Keyset condition for the rows after `after` in the list's order, entries
 * sharing an instant ordered by id so none is skipped or repeated.
 */
function afterPosition(
  direction: SortDirection,
  after: ActivityListPosition,
): Prisma.ActivityEntryWhereInput {
  const past = direction === "desc" ? "lt" : "gt";
  return {
    OR: [
      { createdAt: { [past]: after.value } },
      { createdAt: after.value, id: { [past]: after.id } },
    ],
  };
}

/**
 * One page of the Activity entries of the Feedback of `projectIds`, by
 * instant then id in `direction`, each with the summary of its Project. An
 * entry that cannot be read is left out, and `next` still starts after the
 * last row read, so the paging goes on past it. `next` is `null` on the
 * last page.
 */
export async function listActivity(
  { projectIds, organizationId, direction, after, limit }: ListActivityInput,
  db: typeof prisma = prisma,
) {
  const rows = await db.activityEntry.findMany({
    where: {
      feedback: { projectId: { in: projectIds } },
      ...(after ? afterPosition(direction, after) : {}),
    },
    orderBy: [{ createdAt: direction }, { id: direction }],
    // One row past the page tells whether another page follows.
    take: limit + 1,
    select: {
      ...activityEntryReadSelect,
      feedback: { select: { project: { select: { id: true, name: true } } } },
    },
  });

  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const projectOf = new Map(page.map((row) => [row.id, row.feedback.project]));
  const entries = await toActivityEntryReads(page, organizationId, db);

  return {
    items: entries.flatMap((entry) => {
      const project = projectOf.get(entry.id);
      return project ? [{ ...entry, project }] : [];
    }),
    next:
      rows.length > limit && last
        ? { value: last.createdAt, id: last.id }
        : null,
  };
}

export type ListActivityOutput = Awaited<ReturnType<typeof listActivity>>;
