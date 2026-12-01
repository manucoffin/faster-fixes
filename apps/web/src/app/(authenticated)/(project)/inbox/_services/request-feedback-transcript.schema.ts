import z from "zod";

export const RequestFeedbackTranscriptSchema = z.object({
  feedbackId: z.string(),
});

export type RequestFeedbackTranscriptInput = z.infer<
  typeof RequestFeedbackTranscriptSchema
>;
