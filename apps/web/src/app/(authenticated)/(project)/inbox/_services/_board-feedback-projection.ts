import { readStoredDueDate } from "@/app/_domains/feedback/_helpers/feedback-due-date";
import { readStoredPriority } from "@/app/_domains/feedback/_helpers/feedback-priority";
import { summarizeFeedbackRecording } from "@/app/_domains/feedback/_helpers/read-cached-recording-steps";
import type { Prisma } from "@workspace/db/types";
import { readInboxFeedbackTitle } from "./_inbox-feedback-projection";

// The board loads every Feedback of a Project at once, so it reads only what a
// card shows and what the board filters and sorts on. The detail Sheet reads
// the rest, one Feedback at a time.

export const boardFeedbackSelect = {
  id: true,
  createdAt: true,
  updatedAt: true,
  status: true,
  description: true,
  pageUrl: true,
  videoId: true,
  startMs: true,
  endMs: true,
  priority: true,
  dueDate: true,
  awaitingReplySince: true,
  recordingId: true,
  recordingDurationMs: true,
  recordingFormatVersion: true,
  recordingForm: true,
  reviewer: { select: { name: true } },
  video: { select: { title: true } },
  assignee: {
    select: { id: true, user: { select: { name: true, image: true } } },
  },
  issueLink: { select: { issueNumber: true } },
  linearIssueLink: { select: { issueIdentifier: true } },
  jiraIssueLink: { select: { issueKey: true } },
  trelloIssueLink: { select: { cardId: true } },
  labels: {
    select: { label: { select: { id: true, name: true, color: true } } },
    orderBy: { label: { normalizedName: "asc" } },
  },
  rank: { select: { key: true } },
  // The stored first sentence only: a listing never loads the sentences.
  transcript: { select: { firstSentence: true } },
} satisfies Prisma.FeedbackSelect;

type BoardFeedbackRow = Prisma.FeedbackGetPayload<{
  select: typeof boardFeedbackSelect;
}>;

function readNarratedDurationMs(f: BoardFeedbackRow) {
  if (f.recordingForm !== "narrated") return null;
  // A card shows no step count, so the steps are not loaded.
  const summary = summarizeFeedbackRecording({
    ...f,
    recordingSteps: null,
    recordingStepsVersion: null,
  });
  return summary?.durationMs ?? null;
}

export function toBoardFeedbackItem(f: BoardFeedbackRow) {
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
    reviewerName: f.reviewer.name,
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
    // Null unless the Feedback has a narrated Recording.
    narratedDurationMs: readNarratedDurationMs(f),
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
