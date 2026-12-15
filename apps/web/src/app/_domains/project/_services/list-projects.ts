import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { projectReadSelect, toProjectRead } from "./_project-read";

type ProjectSortField = "createdAt" | "updatedAt";
type SortDirection = "asc" | "desc";

/** Where the previous page stopped: the last row's sort value and id. */
type ProjectListPosition = { value: Date; id: string };

type ListProjectsInput = {
  /** The Projects the caller may read: the list's whole scope. */
  projectIds: string[];
  sort: { field: ProjectSortField; direction: SortDirection };
  /** `null` for the first page. */
  after: ProjectListPosition | null;
  limit: number;
};

/**
 * Keyset condition for the rows after `after` in the list's order, ties on
 * the sort value broken by id so none is skipped or repeated.
 */
function afterPosition(
  { field, direction }: ListProjectsInput["sort"],
  after: ProjectListPosition,
): Prisma.ProjectWhereInput {
  const past = direction === "desc" ? "lt" : "gt";
  return {
    OR: [
      { [field]: { [past]: after.value } },
      { [field]: after.value, id: { [past]: after.id } },
    ],
  };
}

/**
 * One page of the given Projects, in the given order tie-broken by id.
 * `next` is the position the following page starts after, `null` on the last
 * page.
 */
export async function listProjects(
  { projectIds, sort, after, limit }: ListProjectsInput,
  db: typeof prisma = prisma,
) {
  const rows = await db.project.findMany({
    where: {
      id: { in: projectIds },
      ...(after ? afterPosition(sort, after) : {}),
    },
    orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
    // One row past the page tells whether another page follows.
    take: limit + 1,
    select: projectReadSelect,
  });

  const page = rows.slice(0, limit);
  const last = page.at(-1);

  return {
    items: page.map(toProjectRead),
    next:
      rows.length > limit && last
        ? { value: last[sort.field], id: last.id }
        : null,
  };
}

export type ListProjectsOutput = Awaited<ReturnType<typeof listProjects>>;
