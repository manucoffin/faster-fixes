import type { FeedbackWithRecording } from "@/server/recording/refresh-feedback-recording-steps";

/**
 * Whether the team removed the Feedback's narrated Recording: the form stays
 * on the row once the Recording is gone, so an Issue still knows to keep its
 * Diagnostics short.
 */
export function isNarratedRecordingRemoved(
  feedback: Pick<FeedbackWithRecording, "recording" | "recordingForm">,
): boolean {
  return feedback.recordingForm === "narrated" && feedback.recording === null;
}
