import { useMutation, useQueryClient } from "@tanstack/react-query";
import { readReviewerIdentity } from "../../_helpers/reviewer-identity";
import type {
  ReviewPageData,
  ReviewReply,
} from "../../_types/review-page-data";
import { getReviewPageQueryKey } from "./use-review-page-query";
import { ReviewRequestError, sendReviewRequest } from "./send-review-request";

// Refusals that mean the page is stale: the Feedback is gone, the identity no
// longer owns it, or the link was replaced. The read redraws the page.
const STALE_PAGE_CODES = new Set([
  "feedback_not_found",
  "not_feedback_reviewer",
  "reviewer_required",
  "link_not_found",
]);

type ReviewReplyInput = { body: string; attachmentIds: string[] };

type UsePostReplyOptions = {
  secret: string;
  videoId: string;
  feedbackId: string;
  onPosted: () => void;
};

/**
 * Posts a Reply under the Reviewer's own Feedback and appends it to the
 * card. The page is not read again: a new read signs a new playback URL,
 * which reloads the Video.
 */
export function usePostReply({
  secret,
  videoId,
  feedbackId,
  onPosted,
}: UsePostReplyOptions) {
  const queryClient = useQueryClient();
  const queryKey = getReviewPageQueryKey(secret);

  return useMutation({
    mutationFn: (input: ReviewReplyInput) => {
      const identity = readReviewerIdentity(window.localStorage, videoId);
      return sendReviewRequest<ReviewReply>(
        secret,
        `/feedbacks/${encodeURIComponent(feedbackId)}/replies`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(identity ? { "x-reviewer-token": identity.secret } : {}),
          },
          body: JSON.stringify(input),
        },
      );
    },
    onSuccess: (reply) => {
      queryClient.setQueryData<ReviewPageData | null>(queryKey, (page) =>
        page
          ? {
              ...page,
              feedback: page.feedback.map((item) =>
                item.id === feedbackId
                  ? { ...item, replies: [...item.replies, reply] }
                  : item,
              ),
            }
          : page,
      );
      onPosted();
    },
    onError: (error) => {
      if (
        error instanceof ReviewRequestError &&
        STALE_PAGE_CODES.has(error.code ?? "")
      ) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

/** The message shown under the reply field for a refused Reply. */
export function toReplyErrorMessage(error: Error): string {
  if (error instanceof ReviewRequestError && error.code === "rate_limited") {
    return "Too many requests on this video in the last hour. Try again later.";
  }
  return error.message;
}
