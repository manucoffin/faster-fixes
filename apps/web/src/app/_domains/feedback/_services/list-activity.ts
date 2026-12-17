import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { NotFoundError } from "@/server/errors/domain-errors";

import {
  activityEntryReadSelect,
  toActivityEntryReads,
} from "./_activity-read";

type SortDirection = "asc" | "desc";

/** Where the previous page stopped: the last row's instant and id. */
type ActivityListPosition = { value: Date; id: string };

/** The kinds of Actor an entry stores. */
type ActivityActorKind = "user" | "reviewer" | "api" | "tracker" | "system";

/** What the list is narrowed to: each filter given must match. */
export type ActivityFilters = {
  /** Feedback ids, each of them covered. */
  feedbackIds?: string[];
  /** Project ids, each of them covered. */
  projectIds?: string[];
  types?: string[];
  /** Who made the change: kinds of Actor, ids of Users, Reviewers or API tokens. */
  actors?: { kinds: ActivityActorKind[]; ids: string[] };
  /** Exclusive. */
  createdAfter?: Date;
  /** Exclusive. */
  createdBefore?: Date;
};

type ListActivityInput = {
  /** The Projects the caller may read: the list's whole scope. */
  projectIds: string[];
  organizationId: string;
  filters?: ActivityFilters;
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
 * Throws `NotFoundError` as soon as one Feedback or Project asked for lies
 * outside `coveredProjectIds`, whatever else is asked beside it: an empty
 * list must only ever mean that nothing happened.
 */
async function assertCovered(
  db: typeof prisma,
  coveredProjectIds: string[],
  { feedbackIds, projectIds }: ActivityFilters,
) {
  if (projectIds?.some((id) => !coveredProjectIds.includes(id))) {
    throw new NotFoundError("Project not found.");
  }
  if (!feedbackIds) return;
  const wanted = [...new Set(feedbackIds)];
  const covered = await db.feedback.findMany({
    where: { id: { in: wanted }, projectId: { in: coveredProjectIds } },
    select: { id: true },
  });
  if (covered.length < wanted.length) {
    throw new NotFoundError("Feedback not found.");
  }
}

/** The entries made by any of the Actors `actors` names. */
function madeBy({
  kinds,
  ids,
}: NonNullable<ActivityFilters["actors"]>): Prisma.ActivityEntryWhereInput {
  const branches: Prisma.ActivityEntryWhereInput[] = [];
  if (kinds.length > 0) branches.push({ actorKind: { in: kinds } });
  if (ids.length > 0) {
    // An id is the User, Reviewer or API token the entry publishes in `actor`.
    branches.push(
      { actorUserId: { in: ids } },
      { actorReviewerId: { in: ids } },
      { actorTokenId: { in: ids } },
    );
  }
  return { OR: branches };
}

function createdBetween(
  after: Date | undefined,
  before: Date | undefined,
): Prisma.ActivityEntryWhereInput {
  if (!after && !before) return {};
  return {
    createdAt: {
      ...(after ? { gt: after } : {}),
      ...(before ? { lt: before } : {}),
    },
  };
}

/**
 * One page of the Activity entries of the Feedback of `projectIds`, by
 * instant then id in `direction`, each with the summary of its Project. An
 * entry that cannot be read is left out, and `next` still starts after the
 * last row read, so the paging goes on past it. `next` is `null` on the
 * last page. A Feedback or a Project in `filters` outside `projectIds`
 * throws `NotFoundError`.
 */
export async function listActivity(
  {
    projectIds,
    organizationId,
    filters = {},
    direction,
    after,
    limit,
  }: ListActivityInput,
  db: typeof prisma = prisma,
) {
  await assertCovered(db, projectIds, filters);

  const conditions: Prisma.ActivityEntryWhereInput[] = [
    createdBetween(filters.createdAfter, filters.createdBefore),
  ];
  if (filters.actors) conditions.push(madeBy(filters.actors));
  if (after) conditions.push(afterPosition(direction, after));

  const rows = await db.activityEntry.findMany({
    where: {
      feedback: { projectId: { in: filters.projectIds ?? projectIds } },
      ...(filters.feedbackIds
        ? { feedbackId: { in: filters.feedbackIds } }
        : {}),
      ...(filters.types ? { type: { in: filters.types } } : {}),
      AND: conditions,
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
