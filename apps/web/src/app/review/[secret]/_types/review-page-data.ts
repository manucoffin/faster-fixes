import type { FeedbackStatus } from "@/app/_domains/feedback";
import type { ReviewerEmailCard } from "@/app/_domains/feedback/_helpers/reviewer-email-card";
import type { AttachmentLink } from "@/app/_domains/feedback/_types/attachment-link";
import type { VideoSelection } from "@/app/_domains/video/_types/video-selection";

export type ReviewVideo = {
  id: string;
  title: string;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  annotationsOpen: boolean;
  playbackUrl: string;
  posterUrl: string | null;
};

/** A Reply under a Feedback, shaped for a Reviewer. `createdAt` is ISO. */
export type ReviewReply = {
  id: string;
  body: string;
  createdAt: string;
  author: { kind: "team" | "reviewer"; name: string };
  /** Empty when the Reply carries none. */
  attachments: AttachmentLink[];
};

export type ReviewFeedbackItem = VideoSelection & {
  id: string;
  status: FeedbackStatus;
  comment: string;
  screenshotUrl: string | null;
  reviewer: { id: string; name: string };
  createdAt: string;
  startMs: number;
  endMs: number | null;
  /** Oldest first. Internal notes never reach the page. */
  replies: ReviewReply[];
};

/** A Feedback as its create and edit answer it: without its Replies. */
export type ReviewFeedbackWrite = Omit<ReviewFeedbackItem, "replies">;

/** The body of `GET /api/v1/review/{secret}`, as the review page reads it. */
export type ReviewPageData = {
  video: ReviewVideo;
  feedback: ReviewFeedbackItem[];
  /** The browser's own Reviewer, with their "Replies by email" card. */
  reviewer: { id: string; name: string; emailCard: ReviewerEmailCard } | null;
  organization: { name: string };
  /** Whether the Project emails Reviewers at all. */
  sendsReviewerEmails: boolean;
  /**
   * The page was opened from a confirmation email: the address its secret
   * would confirm, or `invalid` when the link no longer works. Null without.
   */
  emailConfirmation: { email: string } | "invalid" | null;
};

/** A confirmation link the page was opened from, as its URL carries it. */
export type ReviewEmailConfirmationParams = {
  reviewerId: string;
  secret: string;
};
