import { getFeedbackTitle, readTitleFirstSentence } from "./get-feedback-title";

const REMINDER_MAX_LENGTH = 200;

/**
 * A short reminder of what a Feedback reports, on one line, for an email
 * about it: its title cut at 200 characters.
 */
export function toFeedbackReminder(feedback: {
  description: string;
  recordingDurationMs: number | null;
  transcript: Parameters<typeof readTitleFirstSentence>[0];
}) {
  const flat = getFeedbackTitle({
    description: feedback.description,
    recordingDurationMs: feedback.recordingDurationMs,
    firstSentence: readTitleFirstSentence(feedback.transcript),
  })
    .replace(/\s+/g, " ")
    .trim();
  return flat.length > REMINDER_MAX_LENGTH
    ? `${flat.slice(0, REMINDER_MAX_LENGTH - 1).trimEnd()}…`
    : flat;
}
