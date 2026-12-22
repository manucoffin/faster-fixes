import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import { type ActorOf, toActivityEntryRow } from "@/app/_domains/feedback";
import {
  announceFeedbackUpdate,
  type FeedbackUpdate,
} from "@/app/_domains/feedback/_services/_announce-feedback-update";
import { prisma } from "@workspace/db";
import {
  reviewFeedbackSelect,
  toReviewFeedbackItem,
} from "../_helpers/to-review-feedback-item";

type UpdateVideoFeedbackDescriptionInput = {
  feedbackId: string;
  description: string;
  actor: ActorOf<"reviewer">;
  /** The Reviewer's name, kept on the Activity entry. */
  actorName: string;
};

/**
 * Rewrites the Description of a Feedback the route already resolved through
 * `findOwnNewVideoFeedback`, so this write applies no access rule of its own.
 * A changed Description records `feedback.description_edited`, the fact
 * only, in the same transaction, and is announced for `feedback.updated`;
 * the same text records nothing.
 */
export async function updateVideoFeedbackDescription(
  {
    feedbackId,
    description,
    actor,
    actorName,
  }: UpdateVideoFeedbackDescriptionInput,
  db: typeof prisma = prisma,
  announceUpdate: (
    data: FeedbackUpdate,
  ) => Promise<unknown> = announceFeedbackUpdate,
) {
  const {
    updated: { screenshot, ...row },
    descriptionEdited,
  } = await db.$transaction(async (tx) => {
    const previous = await tx.feedback.findUnique({
      where: { id: feedbackId },
      select: { description: true },
    });
    const updated = await tx.feedback.update({
      where: { id: feedbackId },
      data: { description },
      select: reviewFeedbackSelect,
    });
    const descriptionEdited =
      previous !== null && previous.description !== description;
    if (descriptionEdited) {
      await tx.activityEntry.create({
        data: {
          feedbackId,
          ...toActivityEntryRow(
            "feedback.description_edited",
            {},
            actor,
            actorName,
          ),
        },
      });
    }
    return { updated, descriptionEdited };
  });

  if (descriptionEdited) {
    // The write is done: a lost announcement never fails it.
    await announceUpdate({
      feedbackId,
      changedBy: { ...actor, name: actorName },
      changes: { description: true },
    }).catch(() => {});
  }

  return toReviewFeedbackItem(
    row,
    screenshot ? await getSignedAssetUrl(screenshot) : null,
  );
}

export type UpdateVideoFeedbackDescriptionOutput = Awaited<
  ReturnType<typeof updateVideoFeedbackDescription>
>;
