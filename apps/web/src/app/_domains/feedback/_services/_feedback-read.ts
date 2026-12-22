import type { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { toAgentFeedbackItem } from "../_helpers/agent-feedback-serializer";
import { readStoredDueDate } from "../_helpers/feedback-due-date";
import { readStoredPriority } from "../_helpers/feedback-priority";
import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import {
  parentAttachmentsSelect,
  toAttachmentRead,
  toSignedAttachmentRead,
} from "./_attachment-read";
import { refreshFeedbackRecording } from "./refresh-feedback-recording";

// One Feedback as a read hands it out, shared by the single read and the API
// v2 listing, so a listed Feedback and a read one never disagree.

export const feedbackReadInclude = {
  project: { select: { id: true, name: true } },
  reviewer: { select: { id: true, name: true, linkGeneration: true } },
  assignee: {
    select: { id: true, user: { select: { name: true, email: true } } },
  },
  labels: { select: { label: { select: { id: true, name: true } } } },
  video: { select: { title: true } },
  screenshot: {
    select: {
      key: true,
      provider: true,
      bucket: true,
      mimeType: true,
      size: true,
    },
  },
  recording: { select: { key: true } },
  transcript: { select: { state: true, language: true, sentences: true } },
  attachments: parentAttachmentsSelect,
} satisfies Prisma.FeedbackInclude;

type FeedbackReadRow = Prisma.FeedbackGetPayload<{
  include: typeof feedbackReadInclude;
}>;

type FeedbackReadOptions = {
  /** Signs each Attachment's read for that many seconds; omitted, unsigned. */
  attachmentUrlExpiresIn?: number;
  /** The Screenshot link the caller already signed; omitted, signed here. */
  screenshotUrl?: string | null;
};

/** The Screenshot link the caller signed, or one signed here. */
function signScreenshotUrl(
  screenshot: FeedbackReadRow["screenshot"],
  signed: string | null | undefined,
) {
  if (signed !== undefined) return signed;
  return screenshot ? getSignedAssetUrl(screenshot) : null;
}

/**
 * One Feedback as a read hands it out. Its own Attachments carry a signed
 * read valid `attachmentUrlExpiresIn` seconds; without it they are listed
 * unsigned, for a caller that publishes no URL.
 */
export async function toFeedbackRead(
  feedback: FeedbackReadRow,
  db: typeof prisma,
  instanceTranscribes: boolean,
  {
    attachmentUrlExpiresIn,
    screenshotUrl: signedScreenshotUrl,
  }: FeedbackReadOptions = {},
) {
  const [screenshotUrl, recording, attachments] = await Promise.all([
    signScreenshotUrl(feedback.screenshot, signedScreenshotUrl),
    refreshFeedbackRecording(feedback, db, instanceTranscribes),
    Promise.all(
      feedback.attachments.map((attachment) =>
        attachmentUrlExpiresIn === undefined
          ? toAttachmentRead(attachment)
          : toSignedAttachmentRead(attachment, attachmentUrlExpiresIn),
      ),
    ),
  ]);

  return {
    item: {
      ...toAgentFeedbackItem(feedback, screenshotUrl),
      recording,
    },
    // Not part of the v1 item, which publishes neither: API v2 summarises the
    // Project and the Reviewer and carries the last change.
    project: feedback.project,
    // Nor these: v2 publishes the Attachments of the Feedback itself.
    attachments,
    reviewer: { id: feedback.reviewer.id, name: feedback.reviewer.name },
    // Nor this: v2 publishes the assignee, a Member, by id and names them in
    // its Markdown.
    assignee: feedback.assignee && {
      id: feedback.assignee.id,
      name: feedback.assignee.user.name || feedback.assignee.user.email,
    },
    // Nor these: v2 publishes the Labels by id and names them in its
    // Markdown, by name so the order is stable.
    labels: feedback.labels
      .map(({ label }) => label)
      .sort((a, b) => a.name.localeCompare(b.name)),
    // Nor this: v2 publishes the Priority as its word.
    priority: readStoredPriority(feedback.priority),
    // Nor this: v2 publishes the due date as `YYYY-MM-DD`.
    dueDate: readStoredDueDate(feedback.dueDate),
    updatedAt: feedback.updatedAt,
    // Nor these: v2 publishes Awaiting reply, the oldest unanswered Reply.
    awaitingReplySince: feedback.awaitingReplySince,
    // What rebuilds the Feedback link; `null` when the Feedback has none: a
    // Video has its Share link, an imported Reviewer no surface.
    feedbackLinkParts:
      feedback.videoId === null && feedback.origin !== "import"
        ? {
            feedbackId: feedback.id,
            reviewerId: feedback.reviewer.id,
            linkGeneration: feedback.reviewer.linkGeneration,
          }
        : null,
    // Nor this: MCP reads the Screenshot's bytes from storage to show it.
    screenshot: feedback.screenshot
      ? {
          key: feedback.screenshot.key,
          contentType: feedback.screenshot.mimeType,
          size: Number(feedback.screenshot.size),
        }
      : null,
    // Not part of the JSON item: the Markdown rendering names the Video.
    videoTitle: feedback.video?.title ?? null,
    // Not part of the JSON item either: the Markdown rendering tells an
    // instance that does not transcribe from a Recording with no transcript.
    instanceTranscribes,
    // Nor this: the Markdown rendering says the team removed the Recording.
    narratedRecordingRemoved:
      feedback.recordingForm === "narrated" && recording === null,
  };
}
