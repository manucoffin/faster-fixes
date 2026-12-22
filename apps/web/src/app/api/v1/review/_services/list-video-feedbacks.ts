import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import {
  reviewerRepliesQuery,
  toReviewerRepliesWithAttachments,
} from "@/app/_domains/feedback/_services/_reviewer-reply";
import { prisma } from "@workspace/db";
import {
  reviewFeedbackSelect,
  toReviewFeedbackItem,
} from "../_helpers/to-review-feedback-item";

/**
 * Every Feedback of the Video, resolved and archived included (the page hides
 * them behind a toggle), each with a Screenshot URL signed for one hour and
 * its Replies shaped for a Reviewer, oldest first, each with its Attachments
 * signed as a download. Internal notes are never selected.
 */
export async function listVideoFeedbacks({
  videoId,
  organizationName,
}: {
  videoId: string;
  organizationName: string;
}) {
  const feedbackList = await prisma.feedback.findMany({
    where: { videoId },
    orderBy: [{ startMs: "asc" }, { createdAt: "asc" }],
    select: { ...reviewFeedbackSelect, comments: reviewerRepliesQuery },
  });

  return Promise.all(
    feedbackList.map(async ({ screenshot, comments, ...row }) => ({
      ...toReviewFeedbackItem(
        row,
        screenshot ? await getSignedAssetUrl(screenshot) : null,
      ),
      replies: await toReviewerRepliesWithAttachments(
        comments,
        organizationName,
      ),
    })),
  );
}

export type ListVideoFeedbacksOutput = Awaited<
  ReturnType<typeof listVideoFeedbacks>
>;
