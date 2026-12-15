/** The body of `GET /api/v1/feedback-link/:feedbackId/:secret`. */
export type FeedbackPageData = {
  organization: { name: string };
  feedback: {
    id: string;
    status: string;
    description: string;
    pageUrl: string | null;
    screenshotUrl: string | null;
  };
};
