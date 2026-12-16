import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { MemberRoleEnum } from "../_helpers/organization-roles";

type MemberSortField = "createdAt" | "updatedAt";
type SortDirection = "asc" | "desc";

/** Where the previous page stopped: the last row's sort value and id. */
type MemberListPosition = { value: Date; id: string };

type ListMembersInput = {
  organizationId: string;
  sort: { field: MemberSortField; direction: SortDirection };
  /** `null` for the first page. */
  after: MemberListPosition | null;
  limit: number;
};

/**
 * Keyset condition for the rows after `after` in the list's order, ties on
 * the sort value broken by id so none is skipped or repeated.
 */
function afterPosition(
  { field, direction }: ListMembersInput["sort"],
  after: MemberListPosition,
): Prisma.MemberWhereInput {
  const past = direction === "desc" ? "lt" : "gt";
  return {
    OR: [
      { [field]: { [past]: after.value } },
      { [field]: after.value, id: { [past]: after.id } },
    ],
  };
}

/**
 * One page of the Members of an Organization, in the given order tie-broken
 * by id. Each carries the User's name and id, never their address nor photo.
 * `next` is the position the following page starts after, `null` on the last
 * page.
 */
export async function listMembers(
  { organizationId, sort, after, limit }: ListMembersInput,
  db: typeof prisma = prisma,
) {
  const rows = await db.member.findMany({
    where: {
      organizationId,
      ...(after ? afterPosition(sort, after) : {}),
    },
    orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
    // One row past the page tells whether another page follows.
    take: limit + 1,
    select: {
      id: true,
      userId: true,
      role: true,
      createdAt: true,
      updatedAt: true,
      user: { select: { name: true } },
    },
  });

  const page = rows.slice(0, limit);
  const last = page.at(-1);

  return {
    items: page.map(({ user, role, ...member }) => ({
      ...member,
      name: user.name,
      role: MemberRoleEnum.parse(role),
    })),
    next:
      rows.length > limit && last
        ? { value: last[sort.field], id: last.id }
        : null,
  };
}

export type ListMembersOutput = Awaited<ReturnType<typeof listMembers>>;

export type MemberRead = ListMembersOutput["items"][number];
