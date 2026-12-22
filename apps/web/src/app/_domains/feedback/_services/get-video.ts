import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import {
  PUBLISHED_VIDEO_STATE,
  toVideoRead,
  videoReadSelect,
} from "./_video-read";

type GetVideoInput = {
  videoId: string;
  /** The Projects the caller may read: the read's whole scope. */
  projectIds: string[];
};

/** One `ready` Video among the given Projects, with its open Feedback count. */
export async function getVideo(
  { videoId, projectIds }: GetVideoInput,
  db: typeof prisma = prisma,
) {
  const video = await db.video.findFirst({
    where: {
      id: videoId,
      projectId: { in: projectIds },
      state: PUBLISHED_VIDEO_STATE,
    },
    select: videoReadSelect,
  });

  if (!video) throw new NotFoundError("Video not found.");

  return toVideoRead(video);
}

export type GetVideoOutput = Awaited<ReturnType<typeof getVideo>>;
