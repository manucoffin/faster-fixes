import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { labelReadSelect } from "./_label-name";

type LabelSortField = "createdAt" | "updatedAt";
type SortDirection = "asc" | "desc";

/** Where the previous page stopped: the last row's sort value and id. */
type LabelListPosition = { value: Date; id: string };

type ListLabelPageInput = {
  organizationId: string;
  sort: { field: LabelSortField; direction: SortDirection };
  /** `null` for the first page. */
  after: LabelListPosition | null;
  limit: number;
};

/**
 * Keyset condition for the rows after `after` in the list's order, ties on
 * the sort value broken by id so none is skipped or repeated.
 */
function afterPosition(
  { field, direction }: ListLabelPageInput["sort"],
  after: LabelListPosition,
): Prisma.LabelWhereInput {
  const past = direction === "desc" ? "lt" : "gt";
  return {
    OR: [
      { [field]: { [past]: after.value } },
      { [field]: after.value, id: { [past]: after.id } },
    ],
  };
}

/**
 * One page of the Organization's Labels, in the given order tie-broken by id.
 * The list is the same whatever Projects the caller covers. `next` is the
 * position the following page starts after, `null` on the last page.
 */
export async function listLabelPage(
  { organizationId, sort, after, limit }: ListLabelPageInput,
  db: typeof prisma = prisma,
) {
  const rows = await db.label.findMany({
    where: {
      organizationId,
      ...(after ? afterPosition(sort, after) : {}),
    },
    orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
    // One row past the page tells whether another page follows.
    take: limit + 1,
    select: labelReadSelect,
  });

  const page = rows.slice(0, limit);
  const last = page.at(-1);

  return {
    items: page,
    next:
      rows.length > limit && last
        ? { value: last[sort.field], id: last.id }
        : null,
  };
}

export type ListLabelPageOutput = Awaited<ReturnType<typeof listLabelPage>>;
