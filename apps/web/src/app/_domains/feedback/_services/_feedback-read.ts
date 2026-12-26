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
    // Nothing below is part of the v1 item: API v2 and MCP publish it.
    project: feedback.project,
    attachments,
    reviewer: { id: feedback.reviewer.id, name: feedback.reviewer.name },
    assignee: feedback.assignee && {
      id: feedback.assignee.id,
      name: feedback.assignee.user.name || feedback.assignee.user.email,
    },
    // Sorted by name so the order is stable.
    labels: feedback.labels
      .map(({ label }) => label)
      .sort((a, b) => a.name.localeCompare(b.name)),
    priority: readStoredPriority(feedback.priority),
    dueDate: readStoredDueDate(feedback.dueDate),
    updatedAt: feedback.updatedAt,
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
    // MCP reads the Screenshot's bytes from storage to show it.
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
