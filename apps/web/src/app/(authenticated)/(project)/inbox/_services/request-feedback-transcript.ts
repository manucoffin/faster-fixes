import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { inngest } from "@/server/inngest";
import {
  buildEvent,
  feedbackTranscriptRequestedEvent,
} from "@/server/inngest/events";
import { isTranscriptionEnabled } from "@/server/transcription/config";
import { prisma } from "@workspace/db";
import type { RequestFeedbackTranscriptInput } from "./request-feedback-transcript.schema";

export type RequestFeedbackTranscriptDeps = {
  db?: typeof prisma;
  transcribes?: boolean;
  sendEvent?: (feedbackId: string) => Promise<unknown>;
};

const PENDING_TRANSCRIPT = {
  state: "pending",
  language: null,
  sentences: [],
  firstSentence: "",
  settledAt: null,
};

/**
 * Asks for a new try on an unavailable transcript, or for a first one on a
 * narrated Recording received before the instance transcribed. Writes the
 * transcript pending and starts the job that transcribes a new Recording, the
 * remux first when no joined file exists. Counts nothing against the Plan and
 * sends no email.
 */
export async function requestFeedbackTranscript(
  { feedbackId, userId }: RequestFeedbackTranscriptInput & { userId: string },
  {
    db = prisma,
    transcribes = isTranscriptionEnabled(),
    sendEvent = (id) =>
      inngest.send(
        buildEvent(feedbackTranscriptRequestedEvent, { feedbackId: id }),
      ),
  }: RequestFeedbackTranscriptDeps = {},
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      recordingId: true,
      recordingForm: true,
      joinedAudioId: true,
      project: { select: { organizationId: true } },
      transcript: { select: { state: true } },
      _count: { select: { audioSegments: true } },
    },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  // Before any other check, so a Member of another Organization learns
  // nothing about the Recording or its transcript.
  const membership = await db.member.findFirst({
    where: { organizationId: feedback.project.organizationId, userId },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  // A removed Recording clears `recordingId`; with neither a joined file nor
  // segments left, the job would have no audio and leave the transcript
  // pending for good.
  const hasAudio =
    feedback.joinedAudioId !== null || feedback._count.audioSegments > 0;
  if (
    feedback.recordingForm !== "narrated" ||
    !feedback.recordingId ||
    !hasAudio
  ) {
    throw new NotFoundError("Narrated recording not found.");
  }

  if (!transcribes) {
    throw new PreconditionFailedError(
      "Transcription is not configured on this instance.",
    );
  }

  const state = feedback.transcript?.state;
  if (state !== undefined && state !== "unavailable") {
    throw new ConflictError(
      state === "pending"
        ? "The transcript is already being prepared."
        : "The transcript is already available.",
    );
  }

  // Conditional writes, so two tries at once start one job.
  const written = state
    ? await db.feedbackTranscript.updateMany({
        where: { feedbackId, state: "unavailable" },
        data: PENDING_TRANSCRIPT,
      })
    : await db.feedbackTranscript.createMany({
        data: [{ feedbackId, ...PENDING_TRANSCRIPT }],
        skipDuplicates: true,
      });

  if (written.count === 0) {
    throw new ConflictError("The transcript is already being prepared.");
  }

  await sendEvent(feedbackId);

  return { id: feedbackId };
}
