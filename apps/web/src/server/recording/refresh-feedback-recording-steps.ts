import { prisma } from "@workspace/db";
import {
  type CachedRecordingSteps,
  RECORDING_STEPS_VERSION,
  readCachedRecordingSteps,
  readPageSelection,
  readRecordingSteps,
} from "@/app/_domains/feedback";
import { getRecordingEvents } from "./get-recording-events";

export type FeedbackWithRecording = {
  id: string;
  selector: string | null;
  metadata: unknown;
  recording: { key: string } | null;
  recordingDurationMs: number | null;
  recordingFormatVersion: number | null;
  /** "automatic" or "narrated" (ADR-0027); `null` with no Recording. */
  recordingForm: string | null;
  recordingSteps: unknown;
  recordingStepsVersion: number | null;
};

/**
 * A Feedback's Recording without the signed link to its file: its steps, from
 * the cache when the derivation version matches, otherwise read from the file
 * and cached. `null` when no Recording has reached the server. An unreadable
 * file never throws: it answers `readable: false` with no steps.
 */
export async function refreshFeedbackRecordingSteps(
  feedback: FeedbackWithRecording,
  db: typeof prisma = prisma,
) {
  const {
    recording,
    recordingDurationMs: durationMs,
    recordingFormatVersion: formatVersion,
  } = feedback;
  if (!recording || durationMs === null || formatVersion === null) {
    return null;
  }

  const derived =
    readCachedRecordingSteps(feedback) ??
    (await deriveAndCache(feedback, recording, formatVersion, db));

  if (!derived) {
    return {
      durationMs,
      startedAt: null,
      endedAt: null,
      readable: false as const,
      steps: [],
    };
  }
  return { durationMs, ...derived, readable: true as const };
}

async function deriveAndCache(
  feedback: FeedbackWithRecording,
  recording: { key: string },
  formatVersion: number,
  db: typeof prisma,
): Promise<CachedRecordingSteps | null> {
  const file = await getRecordingEvents(recording);
  if (!file.readable) return null;

  const result = readRecordingSteps(
    feedback.recordingForm === "narrated"
      ? { formatVersion, events: file.events, form: "narrated" }
      : {
          formatVersion,
          events: file.events,
          selection: readPageSelection({
            selector: feedback.selector,
            metadata: feedback.metadata as Record<string, unknown> | null,
          }),
        },
  );
  if (!result.readable) return null;

  const derived = {
    startedAt: result.startedAt,
    endedAt: result.endedAt,
    steps: result.steps,
  };
  // Only a readable result is cached: a missing object may yet appear.
  try {
    await db.feedback.update({
      where: { id: feedback.id },
      data: {
        recordingSteps: derived,
        recordingStepsVersion: RECORDING_STEPS_VERSION,
      },
      select: { id: true },
    });
  } catch (error) {
    // The cache only saves work: a failed write still answers the steps.
    console.error(
      `Failed to cache Recording steps (feedbackId=${feedback.id}):`,
      error,
    );
  }
  return derived;
}
