import { NARRATED_RECORDING_MAX_DURATION_SECONDS } from "@/app/_domains/feedback";
import { z } from "zod";
import { DiagnosticTrailSchema } from "./create-feedback.schema";

/**
 * The layout of a narrated Recording's events file: a gzip-compressed JSON
 * array of rrweb events, starting with a full snapshot, possibly holding
 * several. Automatic and narrated Recordings share one numbering, the automatic
 * form being 1, so a reader never takes one form for the other.
 */
const NARRATED_RECORDING_FORMAT_VERSION = 2;

const NARRATED_RECORDING_MAX_DURATION_MS =
  NARRATED_RECORDING_MAX_DURATION_SECONDS * 1000;

// Slack for a stop that lands a little after the Widget's own timer.
export const NARRATED_RECORDING_DURATION_TOLERANCE_MS = 5_000;

/** The containers browsers record audio in, and the extension each is stored under. */
export const AUDIO_CONTAINER_EXTENSIONS = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
} as const;

/** `audio/webm;codecs=opus` → `audio/webm`. */
function getAudioContainer(contentType: string) {
  const container = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  return container in AUDIO_CONTAINER_EXTENSIONS
    ? (container as keyof typeof AUDIO_CONTAINER_EXTENSIONS)
    : null;
}

const AudioSegmentSchema = z
  .object({
    // As the browser reported it, codecs included.
    contentType: z.string().max(100),
    // On the Recording's clock: wall-clock milliseconds, as its events.
    startedAt: z.number().int().nonnegative(),
    durationMs: z.number().int().nonnegative(),
  })
  .transform((segment, context) => {
    const container = getAudioContainer(segment.contentType);
    if (!container) {
      context.addIssue({
        code: "custom",
        path: ["contentType"],
        message: "Not a recorded audio container.",
      });
      return z.NEVER;
    }
    return { ...segment, container };
  });

const LanguageHintSchema = z.object({
  languages: z.array(z.string().max(35)).max(20),
  documentLang: z.string().max(35).optional(),
});

/** The `data` part of a narrated Recording upload. */
export const CreateNarratedRecordingFeedbackSchema = z.object({
  // The written note is optional: empty when the Reviewer only spoke.
  comment: z.string().trim().default(""),
  // The page where the Recording started.
  pageUrl: z.url(),
  browserName: z.string().optional(),
  browserVersion: z.string().optional(),
  os: z.string().optional(),
  viewportWidth: z.number().int().optional(),
  viewportHeight: z.number().int().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
  diagnosticTrail: DiagnosticTrailSchema.optional(),
  customMetadata: z.record(z.string(), z.unknown()).optional(),
  durationMs: z
    .number()
    .int()
    .nonnegative()
    .max(
      NARRATED_RECORDING_MAX_DURATION_MS +
        NARRATED_RECORDING_DURATION_TOLERANCE_MS,
    ),
  formatVersion: z.literal(NARRATED_RECORDING_FORMAT_VERSION),
  languageHint: LanguageHintSchema.optional(),
  // In the order of the audio parts of the request.
  audioSegments: z.array(AudioSegmentSchema).min(1),
});

export type CreateNarratedRecordingFeedbackInput = z.infer<
  typeof CreateNarratedRecordingFeedbackSchema
>;
