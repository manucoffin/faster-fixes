import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { deleteAsset } from "@/server/storage/delete-asset";
import { prisma } from "@workspace/db";
import { Prisma } from "@workspace/db/types";
import type { DeleteFeedbackRecordingInput } from "./delete-feedback-recording.schema";

const clearedRecording = {
  recordingId: null,
  recordingDurationMs: null,
  recordingFormatVersion: null,
  recordingSteps: Prisma.DbNull,
  recordingStepsVersion: null,
};

// Keeps `recordingForm` and `recordingClientId`: the form is what says a
// narrated Recording was removed and what the free Plan counts by, and the
// identifier stops a retried upload from creating the Feedback again.
const clearedNarratedRecording = {
  ...clearedRecording,
  joinedAudioId: null,
  joinedAudioContentType: null,
  joinedAudioDurationMs: null,
  audioMap: Prisma.DbNull,
  languageHint: Prisma.DbNull,
};

/**
 * Removes a Feedback's Recording and keeps the Feedback (ADR-0022). Unlike
 * deleting a Feedback, it is open on any Status. A narrated Recording goes
 * with its voice and its transcript (ADR-0028). Nothing is sent to Trackers
 * or Notification channels.
 */
export async function deleteFeedbackRecording(
  { feedbackId, userId }: DeleteFeedbackRecordingInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      recordingId: true,
      recordingForm: true,
      joinedAudioId: true,
      audioSegments: { select: { assetId: true } },
      project: { select: { organizationId: true } },
    },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  const membership = await db.member.findFirst({
    where: { organizationId: feedback.project.organizationId, userId },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  if (!feedback.recordingId) {
    throw new NotFoundError("Recording not found.");
  }

  // The rows are cleared before the files go, so the Feedback reads as one
  // without a Recording even if freeing a file fails halfway.
  if (feedback.recordingForm === "narrated") {
    await db.$transaction(async (tx) => {
      await tx.feedback.update({
        where: { id: feedbackId },
        data: clearedNarratedRecording,
        select: { id: true },
      });
      await tx.feedbackAudioSegment.deleteMany({ where: { feedbackId } });
      await tx.feedbackTranscript.deleteMany({ where: { feedbackId } });
    });
  } else {
    await db.feedback.update({
      where: { id: feedbackId },
      data: clearedRecording,
      select: { id: true },
    });
  }

  const assetIds = [
    feedback.recordingId,
    feedback.joinedAudioId,
    ...feedback.audioSegments.map((segment) => segment.assetId),
  ];
  for (const assetId of assetIds) {
    if (assetId) await deleteAsset(assetId, db);
  }

  return { id: feedbackId };
}
