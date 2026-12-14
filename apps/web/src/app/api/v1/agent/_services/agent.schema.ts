import {
  fromLegacyFeedbackStatus,
  LegacyFeedbackStatusEnum,
} from "@/app/_domains/feedback";
import { z } from "zod";

// v1 keeps the legacy Status words: it accepts `closed` and reads it as the
// Archived Status. Its routes publish with `toLegacyFeedbackStatus`.
const V1FeedbackStatusSchema = LegacyFeedbackStatusEnum.transform(
  fromLegacyFeedbackStatus,
);

export const ListFeedbacksQuerySchema = z.object({
  status: V1FeedbackStatusSchema.optional(),
  page_url: z.url().optional(),
  video: z.uuid().optional(),
  project: z.string().min(1),
  format: z.enum(["json", "markdown"]).default("json"),
});

export type ListFeedbacksQueryInput = z.infer<typeof ListFeedbacksQuerySchema>;

// `format` carries a default, so a caller may omit it.
export type ListFeedbacksQueryValues = z.input<typeof ListFeedbacksQuerySchema>;

export const GetFeedbackQuerySchema = z.object({
  format: z.enum(["json", "markdown"]).default("json"),
});

export type GetFeedbackQueryInput = z.infer<typeof GetFeedbackQuerySchema>;

export const ListVideosQuerySchema = z.object({
  project: z.string().min(1),
});

export type ListVideosQueryInput = z.infer<typeof ListVideosQuerySchema>;

export const UpdateFeedbackStatusSchema = z.object({
  status: V1FeedbackStatusSchema,
});

export type UpdateFeedbackStatusInput = z.infer<
  typeof UpdateFeedbackStatusSchema
>;

export const FeedbackIdSchema = z.uuid();

const FeedbackItemSchema = z
  .object({
    comment: z.string().trim().min(1),
    pageUrl: z.url(),
    status: V1FeedbackStatusSchema.optional(),
    selector: z.string().optional(),
    clickX: z.number().optional(),
    clickY: z.number().optional(),
    browserName: z.string().optional(),
    browserVersion: z.string().optional(),
    os: z.string().optional(),
    viewportWidth: z.number().int().optional(),
    viewportHeight: z.number().int().optional(),
    // Preserve original timestamp from the source tool — useful for migrations.
    createdAt: z.iso.datetime().optional(),
    metadata: z.record(z.string(), z.any()).optional(),
  })
  // v1 takes the Description as `comment`.
  .transform(({ comment, ...item }) => ({ description: comment, ...item }));

export type CreateFeedbackItemInput = z.infer<typeof FeedbackItemSchema>;

export const CreateFeedbacksSchema = z.object({
  project: z.string().min(1),
  reviewer_name: z.string().trim().min(1).max(100).optional(),
  // Free-form tag (e.g. "bugherd", "marker.io") stamped into each feedback's
  // metadata so migrated items remain traceable to their origin tool.
  source: z.string().trim().min(1).max(50).optional(),
  feedbacks: z.array(FeedbackItemSchema).min(1).max(100),
});

export type CreateFeedbacksInput = z.infer<typeof CreateFeedbacksSchema>;
