import { prisma } from "@workspace/db";

type UpdateFeedbackDescriptionInput = {
  feedbackId: string;
  description: string;
};

/**
 * Rewrites the Description of a Feedback the widget already resolved through
 * `getProjectFeedback`, so this write applies no access rule of its own.
 */
export async function updateFeedbackDescription({
  feedbackId,
  description,
}: UpdateFeedbackDescriptionInput) {
  const updated = await prisma.feedback.update({
    where: { id: feedbackId },
    data: { description },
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
