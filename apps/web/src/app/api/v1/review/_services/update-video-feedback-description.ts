import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import { prisma } from "@workspace/db";
import {
  reviewFeedbackSelect,
  toReviewFeedbackItem,
} from "../_helpers/to-review-feedback-item";

type UpdateVideoFeedbackDescriptionInput = {
  feedbackId: string;
  description: string;
};

/**
 * Rewrites the Description of a Feedback the route already resolved through
 * `findOwnNewVideoFeedback`, so this write applies no access rule of its own.
 */
export async function updateVideoFeedbackDescription({
  feedbackId,
  description,
}: UpdateVideoFeedbackDescriptionInput) {
  const { screenshot, ...row } = await prisma.feedback.update({
    where: { id: feedbackId },
    data: { description },
    select: reviewFeedbackSelect,
  });

  return toReviewFeedbackItem(
    row,
    screenshot ? await getSignedAssetUrl(screenshot) : null,
  );
}

export type UpdateVideoFeedbackDescriptionOutput = Awaited<
  ReturnType<typeof updateVideoFeedbackDescription>
>;
