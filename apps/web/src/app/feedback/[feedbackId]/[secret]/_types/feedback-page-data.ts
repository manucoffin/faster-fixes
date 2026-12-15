import type { AttachmentLink } from "@/app/_domains/feedback/_types/attachment-link";

/** The body of `GET /api/v1/feedback-link/:feedbackId/:secret`. */
export type FeedbackPageData = {
  organization: { name: string };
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
};
