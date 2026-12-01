/**
 * What the server shows where a Feedback's comment serves as a title or opens a
 * body. Only a Feedback with a narrated Recording may have an empty comment, so
 * its stored duration names it instead and no surface shows a blank title.
 */
export type FeedbackTitleSource = {
  comment: string;
  recordingDurationMs?: number | null;
};

export function getFeedbackTitle(feedback: FeedbackTitleSource): string {
  if (feedback.comment.trim() !== "") return feedback.comment;
  return formatNarratedRecordingLabel(feedback.recordingDurationMs ?? null);
}

/** "Narrated recording, 1 min 48 s", in English whatever the Widget's labels. */
export function formatNarratedRecordingLabel(
  durationMs: number | null,
): string {
  if (durationMs === null || durationMs <= 0) return "Narrated recording";
  return `Narrated recording, ${formatDuration(durationMs)}`;
}

function formatDuration(durationMs: number): string {
  // Never "0 s": a Recording that exists lasted at least a second to the reader.
  const totalSeconds = Math.max(1, Math.round(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds} s`;
  if (seconds === 0) return `${minutes} min`;
  return `${minutes} min ${seconds} s`;
}
