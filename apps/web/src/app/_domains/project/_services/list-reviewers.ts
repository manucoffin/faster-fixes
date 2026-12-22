import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";
import type { z } from "zod";

import type { ReviewerCreatedViaEnum } from "../_helpers/reviewer-created-via";
import { reviewerReadSelect, toReviewerRead } from "./_reviewer-read";

type ReviewerSortField = "createdAt" | "updatedAt";
type SortDirection = "asc" | "desc";

/** Where the previous page stopped: the last row's sort value and id. */
type ReviewerListPosition = { value: Date; id: string };

type ListReviewersInput = {
  /** The Projects the caller may read, already narrowed by any filter. */
  projectIds: string[];
  filters: {
    createdVia?: z.infer<typeof ReviewerCreatedViaEnum>[];
    /** One address, compared in lower case as it is stored. */
    email?: string;
    isActive?: boolean;
  };
  sort: { field: ReviewerSortField; direction: SortDirection };
  /** `null` for the first page. */
  after: ReviewerListPosition | null;
  limit: number;
};

/**
 * Keyset condition for the rows after `after` in the list's order, ties on
 * the sort value broken by id so none is skipped or repeated.
 */
function afterPosition(
  { field, direction }: ListReviewersInput["sort"],
  after: ReviewerListPosition,
): Prisma.ReviewerWhereInput {
  const past = direction === "desc" ? "lt" : "gt";
  return {
    OR: [
      { [field]: { [past]: after.value } },
      { [field]: after.value, id: { [past]: after.id } },
    ],
  };
}

/**
 * One page of the Reviewers of the given Projects, whatever brought them, in
 * the given order tie-broken by id. `next` is the position the following
 * page starts after, `null` on the last page.
 */
export async function listReviewers(
  { projectIds, filters, sort, after, limit }: ListReviewersInput,
  db: typeof prisma = prisma,
) {
  const rows = await db.reviewer.findMany({
    where: {
      projectId: { in: projectIds },
      ...(filters.createdVia ? { createdVia: { in: filters.createdVia } } : {}),
      ...(filters.email !== undefined
        ? { email: filters.email.trim().toLowerCase() }
        : {}),
      ...(filters.isActive !== undefined ? { isActive: filters.isActive } : {}),
      ...(after ? afterPosition(sort, after) : {}),
    },
    orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
    // One row past the page tells whether another page follows.
    take: limit + 1,
    select: reviewerReadSelect,
  });

  const page = rows.slice(0, limit);
  const last = page.at(-1);

  return {
    items: page.map(toReviewerRead),
    next:
      rows.length > limit && last
        ? { value: last[sort.field], id: last.id }
        : null,
  };
}

export type ListReviewersOutput = Awaited<ReturnType<typeof listReviewers>>;
