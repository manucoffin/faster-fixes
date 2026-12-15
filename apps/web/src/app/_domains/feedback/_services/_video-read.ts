import type { Prisma } from "@workspace/db/types";

import { OPEN_FEEDBACK_STATUSES } from "../_helpers/feedback-status";

// The Video reads live in the feedback domain: they carry the count of a
// Video's open Feedback, a Feedback rule, and feedback already depends on video.

/** Only a `ready` Video is published; an upload in flight is not one yet. */
export const PUBLISHED_VIDEO_STATE = "ready";

/** The row a Video read needs, shared by the list and the single read. */
export const videoReadSelect = {
  id: true,
  title: true,
  filename: true,
  durationMs: true,
  width: true,
  height: true,
  annotationsOpen: true,
  createdAt: true,
  updatedAt: true,
  project: { select: { id: true, name: true } },
  _count: {
    select: {
      feedback: { where: { status: { in: OPEN_FEEDBACK_STATUSES } } },
    },
  },
} satisfies Prisma.VideoSelect;

type VideoReadRow = Prisma.VideoGetPayload<{ select: typeof videoReadSelect }>;

/** A Video as the API hands it out, with its open Feedback counted. */
export function toVideoRead({ _count, ...video }: VideoReadRow) {
  return { ...video, openFeedbackCount: _count.feedback };
}

export type VideoRead = ReturnType<typeof toVideoRead>;
