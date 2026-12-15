import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FeedbackPageRequestError } from "./use-feedback-page-query";

async function postFeedbackPageReply(
  feedbackId: string,
  secret: string,
  body: string,
): Promise<void> {
  const response = await fetch(
    `/api/v1/feedback-link/${encodeURIComponent(feedbackId)}/${encodeURIComponent(secret)}/replies`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
      cache: "no-store",
    },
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

/** Posts a Reply as the link's Reviewer, then reads the page again. */
export function usePostFeedbackPageReply({
  feedbackId,
  secret,
  onPosted,
}: {
  feedbackId: string;
  secret: string;
  onPosted: () => void;
}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: string) =>
      postFeedbackPageReply(feedbackId, secret, body),
    onSuccess: async () => {
      onPosted();
      await queryClient.invalidateQueries({
        queryKey: ["feedback-page", feedbackId, secret],
      });
    },
  });
}
