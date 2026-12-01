import { NotFoundError } from "@/server/errors/domain-errors";
import type { Transcriber } from "@/server/transcription/transcriber";
import type { prisma } from "@workspace/db";
import { z } from "zod";

import { getFirstSentence } from "../_helpers/get-first-sentence";
import {
  getTranscriptSentences,
  readAudioMap,
} from "../_helpers/get-transcript-sentences";

/** The waits between the attempts: about 1, 5, 15 and 40 minutes, so about an hour in all. */
export const TRANSCRIPTION_RETRY_DELAYS = ["1m", "5m", "15m", "40m"] as const;
export const TRANSCRIPTION_ATTEMPTS = TRANSCRIPTION_RETRY_DELAYS.length + 1;

export type UpdateTranscriptDeps = {
  db: typeof prisma;
  /** 1 for the first attempt, up to `TRANSCRIPTION_ATTEMPTS`. */
  attempt?: number;
  /** The stored bytes, `null` when the object is absent. */
  getAudio: (key: string) => Promise<Buffer | null>;
  /** `null` when the instance does not transcribe. */
  transcriber: Transcriber | null;
  now?: () => Date;
};

export type UpdateTranscriptResult =
  /** The transcript left `pending`: the job sends the settled event. */
  | { outcome: "ready" | "empty" | "unavailable" }
  | { outcome: "not-transcribing" }
  /** The Feedback is gone, its narrated Recording removed, or never joined. */
  | { outcome: "no-joined-audio" }
  /** No transcript, or one that is no longer `pending`. */
  | { outcome: "not-pending" }
  /** Left `pending`: another attempt is due after the next delay. */
  | { outcome: "retry" };

const LanguageHintSchema = z.object({
  languages: z.array(z.string()),
  documentLang: z.string().optional(),
});

// Handed to the adapter, which never sends it: the provider detects.
function readLanguageHint(value: unknown) {
  const parsed = LanguageHintSchema.safeParse(value);
  if (!parsed.success) return null;
  return parsed.data.documentLang ?? parsed.data.languages[0] ?? null;
}

// Conditional, so a transcript settled or removed meanwhile is left alone.
async function markTranscriptUnavailable(
  db: typeof prisma,
  feedbackId: string,
  settledAt: Date,
): Promise<UpdateTranscriptResult> {
  const settled = await db.feedbackTranscript.updateMany({
    where: { feedbackId, state: "pending" },
    data: { state: "unavailable", settledAt },
  });
  if (settled.count === 0) return { outcome: "not-pending" };
  return { outcome: "unavailable" };
}

function findTranscribableFeedback(db: typeof prisma, feedbackId: string) {
  return db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      recordingForm: true,
      joinedAudioContentType: true,
      audioMap: true,
      languageHint: true,
      joinedAudio: { select: { key: true } },
      transcript: { select: { state: true } },
    },
  });
}

/**
 * Transcribes a narrated Recording's joined file and stores its transcript,
 * ready with its sentences on the Recording's clock, or empty when nobody
 * spoke. Safe to repeat: a transcript that is no longer pending is never sent
 * to the provider again. A failure that will not heal, or a retriable one on the
 * last attempt, makes it unavailable; an earlier retriable one leaves it
 * pending and reports a retry. A joined file missing from storage is thrown
 * for the job to retry.
 */
export async function updateTranscript(
  feedbackId: string,
  {
    db,
    getAudio,
    transcriber,
    attempt = 1,
    now = () => new Date(),
  }: UpdateTranscriptDeps,
): Promise<UpdateTranscriptResult> {
  if (!transcriber) return { outcome: "not-transcribing" };

  const feedback = await findTranscribableFeedback(db, feedbackId);
  if (!feedback || feedback.recordingForm !== "narrated") {
    return { outcome: "no-joined-audio" };
  }
  const audioMap = readAudioMap(feedback.audioMap);
  if (!feedback.joinedAudio || !feedback.joinedAudioContentType || !audioMap) {
    return { outcome: "no-joined-audio" };
  }
  if (feedback.transcript?.state !== "pending") {
    return { outcome: "not-pending" };
  }

  const audio = await getAudio(feedback.joinedAudio.key);
  if (!audio) throw new NotFoundError("Joined audio missing from storage.");

  const result = await transcriber.transcribe({
    audio,
    contentType: feedback.joinedAudioContentType,
    languageHint: readLanguageHint(feedback.languageHint),
  });
  if (!result.ok) {
    const retry = result.retriable && attempt < TRANSCRIPTION_ATTEMPTS;
    // The reason is log-safe by contract: never the audio or a sentence. It
    // is what tells the owner of a self-hosted instance why transcripts are
    // unavailable.
    console.error(
      `Narrated Recording transcription failed (feedbackId=${feedbackId}, attempt ${attempt} of ${TRANSCRIPTION_ATTEMPTS}, ${retry ? "retrying" : "unavailable"}): ${result.reason}`,
    );
    if (retry) return { outcome: "retry" };
    return markTranscriptUnavailable(db, feedbackId, now());
  }

  const sentences = getTranscriptSentences(result.sentences, audioMap);
  const state = sentences.length > 0 ? "ready" : "empty";
  // Conditional, so a Feedback deleted or a Recording removed during the
  // request, or a run that settled it first, writes nothing.
  const settled = await db.feedbackTranscript.updateMany({
    where: { feedbackId, state: "pending" },
    data: {
      state,
      language: result.language,
      sentences,
      firstSentence: getFirstSentence(sentences),
      settledAt: now(),
    },
  });
  if (settled.count === 0) return { outcome: "not-pending" };
  return { outcome: state };
}
