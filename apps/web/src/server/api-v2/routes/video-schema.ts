import { z } from "@hono/zod-openapi";

import type { VideoRead } from "@/app/_domains/feedback";

import { ProjectSummarySchema } from "./feedback-schema";

export const VideoSchema = z
  .object({
    id: z.string().openapi({ example: "5b7d9f1a-3c5e-4a7b-9d1f-6a8c0e2b4d6f" }),
    title: z.string().openapi({
      description: "The title shown to Reviewers.",
      example: "Launch teaser, cut 3",
    }),
    filename: z.string().openapi({
      description: "The name of the uploaded file.",
      example: "teaser-cut-3.mp4",
    }),
    duration_ms: z.number().int().nullable().openapi({
      description: "The length, in milliseconds; `null` when it was not read.",
      example: 92000,
    }),
    width: z.number().int().nullable().openapi({
      description: "The frame width, in pixels; `null` when it was not read.",
      example: 1920,
    }),
    height: z.number().int().nullable().openapi({
      description: "The frame height, in pixels; `null` when it was not read.",
      example: 1080,
    }),
    annotations_open: z.boolean().openapi({
      description: "Whether Reviewers may still give Feedback on the Video.",
      example: true,
    }),
    open_feedback_count: z.number().int().openapi({
      description: "How many of its Feedback are `new` or `in_progress`.",
      example: 4,
    }),
    project: ProjectSummarySchema,
    created_at: z.string().openapi({
      description: "ISO 8601, UTC.",
      example: "2026-11-03T14:20:00.000Z",
    }),
    updated_at: z.string().openapi({
      description: "ISO 8601, UTC.",
      example: "2026-11-04T09:12:33.000Z",
    }),
  })
  .openapi("Video");

export type ApiV2Video = z.infer<typeof VideoSchema>;

/** The Video the reference shows, in a read and in a list. */
export const VIDEO_EXAMPLE: ApiV2Video = {
  id: "5b7d9f1a-3c5e-4a7b-9d1f-6a8c0e2b4d6f",
  title: "Launch teaser, cut 3",
  filename: "teaser-cut-3.mp4",
  duration_ms: 92000,
  width: 1920,
  height: 1080,
  annotations_open: true,
  open_feedback_count: 4,
  project: {
    id: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
    name: "Marketing site",
  },
  created_at: "2026-11-03T14:20:00.000Z",
  updated_at: "2026-11-04T09:12:33.000Z",
};

/** A Video in the v2 conventions: v1's fields in `snake_case`, plus its Project. */
export function serializeVideo(video: VideoRead): ApiV2Video {
  return {
    id: video.id,
    title: video.title,
    filename: video.filename,
    duration_ms: video.durationMs,
    width: video.width,
    height: video.height,
    annotations_open: video.annotationsOpen,
    open_feedback_count: video.openFeedbackCount,
    project: video.project,
    created_at: video.createdAt.toISOString(),
    updated_at: video.updatedAt.toISOString(),
  };
}
