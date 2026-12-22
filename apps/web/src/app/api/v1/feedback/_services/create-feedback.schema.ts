import { ATTACHMENTS_PER_PARENT } from "@/app/_domains/feedback";
import { z } from "zod";

const ConsoleEntrySchema = z.object({
  level: z.enum(["log", "info", "warn", "error", "debug"]),
  message: z.string(),
  timestamp: z.number(),
  // Consecutive identical messages collapsed into this one entry.
  count: z.number().int().min(1).optional(),
});

const NetworkEntrySchema = z.object({
  method: z.string(),
  url: z.string(),
  status: z.number(),
  duration: z.number(),
  timestamp: z.number(),
});

const LeftOutSchema = z.object({
  console: z.number().int().nonnegative(),
  network: z.number().int().nonnegative(),
});

/**
 * The whole Trail's ceiling, as UTF-8 JSON: the 256 KB a narrated Recording may
 * fill during its capture, its two tails of 50 + 50 entries of about 2 KB each
 * on either side, and the envelope, rounded up.
 */
export const DIAGNOSTIC_TRAIL_MAX_BYTES = 768 * 1024;

export const DiagnosticTrailSchema = z
  .object({
    console: z.array(ConsoleEntrySchema),
    network: z.array(NetworkEntrySchema),
    // Entries the Widget left out of each stream to stay within its budget.
    leftOut: LeftOutSchema.optional(),
  })
  .refine(
    (trail) =>
      Buffer.byteLength(JSON.stringify(trail)) <= DIAGNOSTIC_TRAIL_MAX_BYTES,
    { message: "The Diagnostic Trail exceeds its size limit." },
  );

export const CreateFeedbackSchema = z.object({
  comment: z.string().trim().min(1),
  pageUrl: z.url(),
  selector: z.string().optional(),
  clickX: z.number().optional(),
  clickY: z.number().optional(),
  browserName: z.string().optional(),
  browserVersion: z.string().optional(),
  os: z.string().optional(),
  viewportWidth: z.number().int().optional(),
  viewportHeight: z.number().int().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
  diagnosticTrail: DiagnosticTrailSchema.optional(),
  // Only the shape is checked: limits are applied by normalisation on ingest so
  // an over-limit payload from an outdated client is never rejected.
  customMetadata: z.record(z.string(), z.unknown()).optional(),
  // The Widget's word that a Recording upload follows; never stored.
  recordingFollows: z.boolean().optional(),
  // Ready Attachments the same Reviewer uploaded, attached at the creation.
  attachments: z
    .array(z.string().min(1))
    .max(ATTACHMENTS_PER_PARENT)
    .optional(),
});

export type CreateFeedbackInput = z.infer<typeof CreateFeedbackSchema>;
