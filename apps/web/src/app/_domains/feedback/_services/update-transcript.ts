import { NotFoundError } from "@/server/errors/domain-errors";
import type { Transcriber } from "@/server/transcription/transcriber";
import type { prisma } from "@workspace/db";
import { z } from "zod";

import { getFirstSentence } from "../_helpers/get-first-sentence";
import {
  getTranscriptSentences,
  readAudioMap,
} from "../_helpers/get-transcript-sentences";

export type UpdateTranscriptDeps = {
  db: typeof prisma;
  /** The stored bytes, `null` when the object is absent. */
  getAudio: (key: string) => Promise<Buffer | null>;
  /** `null` when the instance does not transcribe. */
  transcriber: Transcriber | null;
  now?: () => Date;
};

export type UpdateTranscriptResult =
  /** The transcript left `pending`: the job sends the settled event. */
  | { outcome: "ready" | "empty" }
  | { outcome: "not-transcribing" }
  /** The Feedback is gone, its narrated Recording removed, or never joined. */
  | { outcome: "no-joined-audio" }
  /** No transcript, or one that is no longer `pending`. */
  | { outcome: "not-pending" }
  /** Left `pending`; failures and retries are #575. */
  | { outcome: "failed"; retriable: boolean };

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
 * to the provider again. A joined file missing from storage is thrown for the
 * job to retry.
 */
export async function updateTranscript(
  feedbackId: string,
  { db, getAudio, transcriber, now = () => new Date() }: UpdateTranscriptDeps,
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
    // The reason is log-safe by contract: never the audio or a sentence.
    console.error(
      `Narrated Recording transcription failed (feedbackId=${feedbackId}): ${result.reason}`,
    );
    return { outcome: "failed", retriable: result.retriable };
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
