import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FeedbackPageRequestError } from "./use-feedback-page-query";

/** The card's acts that take no input, each a `POST` under `email/`. */
type ReviewerEmailCardAction = "resend" | "cancel" | "remove" | "resume";

async function postCardAction(
  feedbackId: string,
  secret: string,
  action: ReviewerEmailCardAction,
): Promise<void> {
  const response = await fetch(
    `/api/v1/feedback-link/${encodeURIComponent(feedbackId)}/${encodeURIComponent(secret)}/email/${action}`,
    { method: "POST", cache: "no-store" },
  );
  if (response.ok) return;

  const error = (await response.json().catch(() => null)) as {
    error?: string;
    code?: string;
  } | null;
  throw new FeedbackPageRequestError(
    error?.error ?? "Something went wrong. Please try again.",
    error?.code ?? null,
  );
}

/**
 * One button of the "Replies by email" card, such as "Send again" or
 * "Cancel": runs the act, then reads the page again so the card shows its new
 * state.
 */
export function useReviewerEmailCardAction({
  feedbackId,
  secret,
  action,
}: {
  feedbackId: string;
  secret: string;
  action: ReviewerEmailCardAction;
}) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => postCardAction(feedbackId, secret, action),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["feedback-page", feedbackId, secret],
      }),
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
  if (error instanceof FeedbackPageRequestError) {
    if (error.code === "rate_limited") {
      return "Too many attempts. Try again later.";
    }
    if (error.code === "link_not_found") return "This link no longer works.";
  }
  return error.message;
}
