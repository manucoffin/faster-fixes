import { readFeedbackTitle } from "@/app/_domains/feedback";
import { readStoredDueDate } from "@/app/_domains/feedback/_helpers/feedback-due-date";
import { readStoredPriority } from "@/app/_domains/feedback/_helpers/feedback-priority";
import { summarizeFeedbackRecording } from "@/app/_domains/feedback/_helpers/read-cached-recording-steps";
import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import type { CustomMetadata } from "@fasterfixes/core";
import type { Prisma } from "@workspace/db/types";

// The inbox projection of a Feedback, shared by every read that feeds the
// detail Sheet (the single Feedback, the Video page) so it accepts their items
// as is. The board's cards have a lighter one, in `_board-feedback-projection`.

export const inboxFeedbackInclude = {
  // The source and the Status let the panel mark and act on a Reviewer from
  // an Open origin, whose name need not be unique. The address lets it remove
  // the one a Reviewer of a Video set themself, who is on no Reviewers list.
  reviewer: {
    select: {
      id: true,
      name: true,
      email: true,
      createdVia: true,
      isActive: true,
    },
  },
  video: { select: { title: true } },
  assignee: {
    select: {
      id: true,
      user: { select: { id: true, name: true, image: true } },
    },
  },
  screenshot: {
    select: { id: true, key: true, provider: true, bucket: true },
  },
  issueLink: {
    select: {
      issueNumber: true,
      issueUrl: true,
      issueState: true,
    },
  },
  linearIssueLink: {
    select: {
      issueId: true,
      issueIdentifier: true,
      issueUrl: true,
      issueStateType: true,
    },
  },
  jiraIssueLink: {
    select: {
      issueId: true,
      issueKey: true,
      issueUrl: true,
      issueStatusCategory: true,
    },
  },
  trelloIssueLink: {
    select: {
      cardId: true,
      cardShortLink: true,
      cardUrl: true,
      archived: true,
    },
  },
  // By name, as the rail and the card show them.
  labels: {
    select: { label: { select: { id: true, name: true, color: true } } },
    orderBy: { label: { normalizedName: "asc" } },
  },
  rank: { select: { key: true } },
  // The stored first sentence only: a listing never loads the sentences.
  transcript: { select: { firstSentence: true } },
} satisfies Prisma.FeedbackInclude;

type InboxFeedbackRow = Prisma.FeedbackGetPayload<{
  include: typeof inboxFeedbackInclude;
}>;

type InboxRecordingColumns = Parameters<
  typeof summarizeFeedbackRecording
>[0] & {
  recordingForm: string | null;
};

/**
 * The Recording of an inbox item with its form, and whether a narrated one was
 * removed: the form outlives the removal, the Recording does not.
 */
export function summarizeInboxRecording(f: InboxRecordingColumns) {
  const summary = summarizeFeedbackRecording(f);
  const form: "narrated" | "automatic" =
    f.recordingForm === "narrated" ? "narrated" : "automatic";
  return {
    recording: summary ? { ...summary, form } : null,
    narratedRecordingRemoved: summary === null && form === "narrated",
  };
}

/** The title of an inbox item and where it came from (note, first sentence, label). */
export function readInboxFeedbackTitle(f: {
  description: string;
  recordingDurationMs: number | null;
  transcript: { firstSentence: string } | null;
}) {
  const title = readFeedbackTitle({
    description: f.description,
    recordingDurationMs: f.recordingDurationMs,
    firstSentence: f.transcript?.firstSentence ?? null,
  });
  return { description: title.text, titleSource: title.source };
}

export async function toInboxFeedbackItem(f: InboxFeedbackRow) {
  return {
    id: f.id,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
    status: f.status,
    ...readInboxFeedbackTitle(f),
    pageUrl: f.pageUrl,
    // Null on a page Feedback (ADR-0020).
    videoId: f.videoId,
    videoTitle: f.video?.title ?? null,
    startMs: f.startMs,
    endMs: f.endMs,
    frameX: f.frameX,
    frameY: f.frameY,
    frameWidth: f.frameWidth,
    frameHeight: f.frameHeight,
    clickX: f.clickX,
    clickY: f.clickY,
    selector: f.selector,
    browserName: f.browserName,
    browserVersion: f.browserVersion,
    os: f.os,
    viewportWidth: f.viewportWidth,
    viewportHeight: f.viewportHeight,
    reviewer: f.reviewer,
    assignee: f.assignee
      ? {
          id: f.assignee.id,
          name: f.assignee.user.name,
          image: f.assignee.user.image,
        }
      : null,
    priority: readStoredPriority(f.priority),
    // `YYYY-MM-DD`: the browser never turns it into an instant.
    dueDate: readStoredDueDate(f.dueDate),
    labels: f.labels.map(({ label }) => label),
    screenshotUrl: f.screenshot ? await getSignedAssetUrl(f.screenshot) : null,
    metadata: f.metadata as Record<string, unknown> | null,
    customMetadata: f.customMetadata as CustomMetadata | null,
    ...summarizeInboxRecording(f),
    issueLink: f.issueLink,
    linearIssueLink: f.linearIssueLink,
    jiraIssueLink: f.jiraIssueLink,
    trelloIssueLink: f.trelloIssueLink,
    rank: f.rank?.key ?? null,
    // When the Reviewer's oldest unanswered Reply was posted; null when the
    // Feedback is not Awaiting reply.
    awaitingReplySince: f.awaitingReplySince,
  };
}
