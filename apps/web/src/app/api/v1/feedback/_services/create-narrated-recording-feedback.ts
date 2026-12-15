import { toActivityEntryRow } from "@/app/_domains/feedback";
import { inngest } from "@/server/inngest";
import {
  buildEvent,
  feedbackCreatedEvent,
  narratedRecordingLimitReachedEvent,
} from "@/server/inngest/events";
import { isTranscriptionEnabled } from "@/server/transcription/config";
import { normalizeCustomMetadata } from "@fasterfixes/core";
import { prisma } from "@workspace/db";
import { formatCreatedFeedback } from "../_helpers/format-created-feedback";
import type { CreateNarratedRecordingFeedbackInput } from "./create-narrated-recording-feedback.schema";

type CreateNarratedRecordingFeedbackServiceInput = {
  projectId: string;
  /** The Project's Organization, which the usage record is counted against. */
  organizationId: string;
  reviewerId: string;
  /** Kept on the `feedback.created` Activity entry as its Actor's name. */
  reviewerName: string;
  /** The identifier the Widget generated when the Recording started. */
  recordingClientId: string;
  /** The Asset of the events file, already stored. */
  eventsId: string;
  /** Each audio segment as described in `data`, with the Asset it is stored under, in order. */
  audioSegments: (CreateNarratedRecordingFeedbackInput["audioSegments"][number] & {
    assetId: string;
  })[];
  data: CreateNarratedRecordingFeedbackInput;
  /** Whether this Recording brings the Organization's count to its Plan's limit. */
  reachesCount: boolean;
};

/**
 * Records a Feedback whose subject is a narrated Recording, with its events and
 * audio segments already in storage, and the usage record the paid Plans count,
 * then announces it to the Integrations, and to the owners' email when it
 * brings the count to its limit. The Feedback has no Selection: no
 * selector, no click point, no Pin. The caller has already resolved the
 * Project, matched the origin, checked the Reviewer token and the Plan limit.
 */
export async function createNarratedRecordingFeedback({
  projectId,
  organizationId,
  reviewerId,
  reviewerName,
  recordingClientId,
  eventsId,
  audioSegments,
  data,
  reachesCount,
}: CreateNarratedRecordingFeedbackServiceInput) {
  const customMetadata = data.customMetadata
    ? normalizeCustomMetadata(data.customMetadata).customMetadata
    : {};

  // One transaction: a failed Feedback leaves no usage record. The record is
  // written on every instance and stamped by the server's clock.
  const [feedback] = await prisma.$transaction([
    prisma.feedback.create({
      data: {
        projectId,
        reviewerId,
        origin: "widget",
        description: data.comment,
        pageUrl: data.pageUrl,
        browserName: data.browserName,
        browserVersion: data.browserVersion,
        os: data.os,
        viewportWidth: data.viewportWidth,
        viewportHeight: data.viewportHeight,
        metadata: data.metadata,
        diagnosticTrail: data.diagnosticTrail,
        customMetadata:
          Object.keys(customMetadata).length > 0 ? customMetadata : undefined,
        recordingId: eventsId,
        recordingDurationMs: data.durationMs,
        recordingFormatVersion: data.formatVersion,
        recordingForm: "narrated",
        recordingClientId,
        languageHint: data.languageHint,
        // Created in the same statement as the Feedback, so neither exists alone.
        audioSegments: {
          create: audioSegments.map((segment, position) => ({
            position,
            assetId: segment.assetId,
            contentType: segment.contentType,
            startedAt: new Date(segment.startedAt),
            durationMs: segment.durationMs,
          })),
        },
        // Pending from the start, so no reader sees a narrated Recording with no
        // state where a transcript is coming.
        transcript: isTranscriptionEnabled()
          ? { create: { state: "pending" } }
          : undefined,
        activityEntries: {
          create: toActivityEntryRow(
            "feedback.created",
            { origin: "widget" },
            { kind: "reviewer", reviewerId },
            reviewerName,
          ),
        },
      },
      // Awaiting reply is never selected on a path that serves a Reviewer.
      omit: { awaitingReplySince: true, replyAnsweredAt: true },
      include: { reviewer: { select: { id: true, name: true } } },
    }),
    prisma.narratedRecordingUsage.create({ data: { organizationId } }),
  ]);

  // Fire-and-forget, as on creation: a slow Integration must not hold up the
  // Widget's answer.
  inngest
    .send(
      buildEvent(feedbackCreatedEvent, {
        feedbackId: feedback.id,
        narratedRecording: true,
      }),
    )
    .catch(() => {});

  // The owners' email is sent in the background, so the upload never waits on
  // the mailer; a lost event only costs that email.
  if (reachesCount) {
    inngest
      .send(buildEvent(narratedRecordingLimitReachedEvent, { organizationId }))
      .catch(() => {});
  }

  return formatCreatedFeedback(feedback);
}

export type CreateNarratedRecordingFeedbackOutput = Awaited<
  ReturnType<typeof createNarratedRecordingFeedback>
>;
