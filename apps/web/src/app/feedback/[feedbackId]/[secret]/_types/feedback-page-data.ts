import type { ReviewerEmailCard } from "@/app/_domains/feedback/_helpers/reviewer-email-card";
import type { AttachmentLink } from "@/app/_domains/feedback/_types/attachment-link";

/** The body of `GET /api/v1/feedback-link/:feedbackId/:secret`. */
export type FeedbackPageData = {
  organization: { name: string };
  project: { domain: string };
  feedback: {
    id: string;
    status: string;
    description: string;
    pageUrl: string | null;
    screenshotUrl: string | null;
    attachments: AttachmentLink[];
  };
  /** Oldest first. `createdAt` is an ISO timestamp. */
  replies: {
    id: string;
    body: string;
    createdAt: string;
    author: { kind: "team" | "reviewer"; name: string };
    attachments: AttachmentLink[];
  }[];
  emailCard: ReviewerEmailCard;
  /**
   * The page was opened from a confirmation email: the address its secret
   * would confirm, or `invalid` when the link no longer works. Null without.
   */
  emailConfirmation: { email: string } | "invalid" | null;
};
