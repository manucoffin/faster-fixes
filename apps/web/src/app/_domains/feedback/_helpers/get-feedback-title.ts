/**
 * What the server shows where a Feedback's description serves as a title or opens a
 * body: the written note, else the first sentence said, else the fallback label.
 * Only a Feedback with a narrated Recording may have an empty description, so no
 * surface shows a blank title. Plain text: quotes and the cut at 80 characters
 * stay with each surface. The Widget's read path never passes a first sentence.
 */
export type FeedbackTitleSource = {
  description: string;
  recordingDurationMs?: number | null;
  firstSentence?: string | null;
};

export function getFeedbackTitle(feedback: FeedbackTitleSource): string {
  return readFeedbackTitle(feedback).text;
}

/**
 * What a title reads of a transcript: its state and its stored first sentence,
 * never its sentences (ADR-0028). A Prisma `select` for the transcript relation.
 */
export const FEEDBACK_TITLE_TRANSCRIPT_SELECT = {
  state: true,
  firstSentence: true,
} as const;

/** The stored first sentence of a ready transcript, else `null`. */
export function readTitleFirstSentence(
  transcript: { state: string; firstSentence: string } | null | undefined,
): string | null {
  if (transcript?.state !== "ready") return null;
  return transcript.firstSentence;
}

/** Where a title came from, so a surface can style each source its own way. */
export type FeedbackTitleOrigin = "note" | "firstSentence" | "label";

/** The title of {@link getFeedbackTitle} with where it came from. */
export function readFeedbackTitle(feedback: FeedbackTitleSource): {
  text: string;
  source: FeedbackTitleOrigin;
} {
  if (feedback.description.trim() !== "") {
    return { text: feedback.description, source: "note" };
  }
  const firstSentence = feedback.firstSentence?.trim() ?? "";
  if (firstSentence !== "") {
    return { text: firstSentence, source: "firstSentence" };
  }
  return {
    text: formatNarratedRecordingLabel(feedback.recordingDurationMs ?? null),
    source: "label",
  };
}

/** "Narrated recording, 1 min 48 s", in English whatever the Widget's labels. */
export function formatNarratedRecordingLabel(
  durationMs: number | null,
): string {
  if (durationMs === null || durationMs <= 0) return "Narrated recording";
  return `Narrated recording, ${formatNarratedRecordingDuration(durationMs)}`;
}

/** "1 min 48 s": a narrated Recording's duration as its label writes it. */
export function formatNarratedRecordingDuration(durationMs: number): string {
  // Never "0 s": a Recording that exists lasted at least a second to the reader.
  const totalSeconds = Math.max(1, Math.round(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds} s`;
  if (seconds === 0) return `${minutes} min`;
  return `${minutes} min ${seconds} s`;
}
