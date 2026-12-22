import { useMutation } from "@tanstack/react-query";
import {
  ReviewerEmailCardRequestError,
  sendReviewerEmailCardRequest,
  type ReviewerEmailCardEndpoint,
} from "./send-reviewer-email-card-request";

/** A live confirmation link the page was opened from. */
export type ReviewerEmailConfirmationLink = {
  secret: string;
  email: string;
  /** The Reviewer the link designates, on the Share link page. */
  reviewerId?: string;
};

/**
 * The "Confirm email address" button of the card, on a page opened from a
 * confirmation email. Opening the page confirmed nothing; this does.
 */
export function useConfirmReviewerEmail({
  endpoint,
  confirmation,
  onConfirmed,
  onLinkDead,
}: {
  endpoint: ReviewerEmailCardEndpoint;
  confirmation: ReviewerEmailConfirmationLink;
  onConfirmed: (email: string) => void;
  onLinkDead: () => void;
}) {
  const mutation = useMutation({
    mutationFn: async () => {
      const body = await sendReviewerEmailCardRequest<{ email: string }>(
        endpoint,
        "email/confirm",
        {
          confirmation: confirmation.secret,
          reviewerId: confirmation.reviewerId,
        },
      );
      return body?.email ?? confirmation.email;
    },
    onSuccess: (email) => onConfirmed(email),
    onError: (error) => {
      if (
        error instanceof ReviewerEmailCardRequestError &&
        error.code === "confirmation_link_dead"
      ) {
        onLinkDead();
      }
    },
  });

  return {
    confirm: () => mutation.mutate(),
    isPending: mutation.isPending,
    errorMessage: toErrorMessage(mutation.error),
  };
}

// A dead link is not an error of the button: the card shows its neutral line.
function toErrorMessage(error: Error | null) {
  if (error === null) return null;
  if (error instanceof ReviewerEmailCardRequestError) {
    if (error.code === "confirmation_link_dead") return null;
    if (error.code === "rate_limited") {
      return "Too many attempts. Try again later.";
    }
  }
  return error.message;
}
