import { vi } from "vitest";

export type FakeVideoDbOptions = {
  hasVideo?: boolean;
  membership?: { id: string } | null;
};

/**
 * A database holding `video_1` of `org_1` with these fields. An update writes
 * the row in memory and returns the selected fields only.
 */
export function fakeVideoDb<Fields extends object>(
  fields: Fields,
  { hasVideo = true, membership = { id: "member_1" } }: FakeVideoDbOptions = {},
) {
  const video = {
    id: "video_1",
    project: { organizationId: "org_1" },
    ...fields,
  };
  const state = { videos: hasVideo ? [video] : [] };
  const db = {
    video: {
      findUnique: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(state.videos.find((v) => v.id === where.id) ?? null),
      ),
      update: vi.fn(
        ({
          where,
          data,
          select,
        }: {
          where: { id: string };
          data: Partial<Fields>;
          select: Record<string, true>;
        }) => {
          const stored = state.videos.find((v) => v.id === where.id);
          const updated = Object.assign(stored ?? {}, data);
          return Promise.resolve(
            Object.fromEntries(
              Object.entries(updated).filter(([field]) => field in select),
            ),
          );
        },
      ),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
  };
  return { db, state };
}
