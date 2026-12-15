import { type ActorOf, toActivityEntryRow } from "@/app/_domains/feedback";
import { prisma } from "@workspace/db";

type UpdateFeedbackDescriptionInput = {
  feedbackId: string;
  description: string;
  actor: ActorOf<"reviewer">;
  /** The Reviewer's name, kept on the Activity entry. */
  actorName: string;
};

/**
 * Rewrites the Description of a Feedback the widget already resolved through
 * `getReviewerFeedback`, so this write applies no access rule of its own.
 * A changed Description records `feedback.description_edited`, the fact
 * only, in the same transaction; the same text records nothing.
 */
export async function updateFeedbackDescription({
  feedbackId,
  description,
  actor,
  actorName,
}: UpdateFeedbackDescriptionInput) {
  const updated = await prisma.$transaction(async (tx) => {
    const previous = await tx.feedback.findUnique({
      where: { id: feedbackId },
      select: { description: true },
    });
    const row = await tx.feedback.update({
      where: { id: feedbackId },
      data: { description },
    });
    if (previous && previous.description !== description) {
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
    return row;
  });

  return {
    id: updated.id,
    // The Widget reads the Description as `comment` (`@fasterfixes/core`).
    comment: updated.description,
    updatedAt: updated.updatedAt,
  };
}

export type UpdateFeedbackDescriptionOutput = Awaited<
  ReturnType<typeof updateFeedbackDescription>
>;
