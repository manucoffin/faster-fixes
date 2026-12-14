import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import {
  PUBLISHED_VIDEO_STATE,
  toVideoRead,
  videoReadSelect,
} from "./_video-read";

type VideoSortField = "createdAt" | "updatedAt";
type SortDirection = "asc" | "desc";

/** Where the previous page stopped: the last row's sort value and id. */
type VideoListPosition = { value: Date; id: string };

type ListVideosInput = {
  /** The Projects the caller may read: the list's whole scope. */
  projectIds: string[];
  sort: { field: VideoSortField; direction: SortDirection };
  /** `null` for the first page. */
  after: VideoListPosition | null;
  limit: number;
};

/**
 * Keyset condition for the rows after `after` in the list's order, ties on
 * the sort value broken by id so none is skipped or repeated.
 */
function afterPosition(
  { field, direction }: ListVideosInput["sort"],
  after: VideoListPosition,
): Prisma.VideoWhereInput {
  const past = direction === "desc" ? "lt" : "gt";
  return {
    OR: [
      { [field]: { [past]: after.value } },
      { [field]: after.value, id: { [past]: after.id } },
    ],
  };
}

/**
 * One page of the `ready` Videos of the given Projects, in the given order
 * tie-broken by id. `next` is the position the following page starts after,
 * `null` on the last page.
 */
export async function listVideos(
  { projectIds, sort, after, limit }: ListVideosInput,
  db: typeof prisma = prisma,
) {
  const rows = await db.video.findMany({
    where: {
      projectId: { in: projectIds },
      state: PUBLISHED_VIDEO_STATE,
      ...(after ? afterPosition(sort, after) : {}),
    },
    orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
    // One row past the page tells whether another page follows.
    take: limit + 1,
    select: videoReadSelect,
  });

  const page = rows.slice(0, limit);
  const last = page.at(-1);

  return {
    items: page.map(toVideoRead),
    next:
      rows.length > limit && last
        ? { value: last[sort.field], id: last.id }
        : null,
  };
}

export type ListVideosOutput = Awaited<ReturnType<typeof listVideos>>;
