import { z } from "zod";

export const GetNarratedRecordingUsageSchema = z.object({
  organizationId: z.string(),
});

export type GetNarratedRecordingUsageInput = z.infer<
  typeof GetNarratedRecordingUsageSchema
>;
