import { useMutation } from "@tanstack/react-query";
import {
  ReviewerEmailCardRequestError,
  sendReviewerEmailCardRequest,
  type ReviewerEmailCardEndpoint,
} from "./send-reviewer-email-card-request";

/** The card's acts that take no input, each a `POST` under `email/`. */
type ReviewerEmailCardAction = "resend" | "cancel" | "remove" | "resume";

/**
 * One button of the "Replies by email" card, such as "Send again" or
 * "Cancel": runs the act, then lets the page show the card's new state.
 */
export function useReviewerEmailCardAction({
  endpoint,
  action,
}: {
  endpoint: ReviewerEmailCardEndpoint;
  action: ReviewerEmailCardAction;
}) {
  const mutation = useMutation({
    mutationFn: () => sendReviewerEmailCardRequest(endpoint, `email/${action}`),
    onSuccess: (answer) => endpoint.onActed(answer),
  });

  return {
    run: () => mutation.mutate(),
    isPending: mutation.isPending,
    isSuccess: mutation.isSuccess,
    errorMessage: toErrorMessage(mutation.error),
  };
}

function toErrorMessage(error: Error | null) {
  if (error === null) return null;
  if (error instanceof ReviewerEmailCardRequestError) {
    if (error.code === "rate_limited") {
      return "Too many attempts. Try again later.";
    }
    if (error.code === "link_not_found") return "This link no longer works.";
  }
  return error.message;
}
