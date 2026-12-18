import { useMutation } from "@tanstack/react-query";
import { FeedbackPageRequestError } from "./use-feedback-page-query";

async function postEmailConfirmation(
  feedbackId: string,
  secret: string,
  confirmation: string,
): Promise<{ email: string }> {
  const response = await fetch(
    `/api/v1/feedback-link/${encodeURIComponent(feedbackId)}/${encodeURIComponent(secret)}/email/confirm`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation }),
      cache: "no-store",
    },
  );

  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return body as { email: string };

  const error = body as { error?: string; code?: string } | null;
  throw new FeedbackPageRequestError(
    error?.error ?? "Something went wrong. Please try again.",
    error?.code ?? null,
  );
}

/**
 * The "Confirm email address" button of the card, on a page opened from a
 * confirmation email. Opening the page confirmed nothing; this does.
 */
export function useConfirmReviewerEmail({
  feedbackId,
  secret,
  confirmation,
  onConfirmed,
  onLinkDead,
}: {
  feedbackId: string;
  secret: string;
  confirmation: string;
  onConfirmed: (email: string) => void;
  onLinkDead: () => void;
}) {
  const mutation = useMutation({
    mutationFn: () => postEmailConfirmation(feedbackId, secret, confirmation),
    onSuccess: ({ email }) => onConfirmed(email),
    onError: (error) => {
      if (
        error instanceof FeedbackPageRequestError &&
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
  if (error instanceof FeedbackPageRequestError) {
    if (error.code === "confirmation_link_dead") return null;
    if (error.code === "rate_limited") {
      return "Too many attempts. Try again later.";
    }
  }
  return error.message;
}
