import { vi } from "vitest";

export type Membership = { organizationId: string; userId: string };

/** The rows that open a Video to its reader: the Video, then the membership. */
export function fakeVideoAccess(
  video: { id: string } | null,
  memberships: Membership[],
) {
  return {
    video: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        video?.id === where.id ? video : null,
      ),
    },
    member: {
      findFirst: vi.fn(async ({ where }: { where: Membership }) =>
        memberships.some(
          (m) =>
            m.organizationId === where.organizationId &&
            m.userId === where.userId,
        )
          ? { id: "member_1" }
          : null,
      ),
    },
  };
}
