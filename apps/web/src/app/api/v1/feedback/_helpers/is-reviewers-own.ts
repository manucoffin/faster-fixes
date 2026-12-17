/**
 * Whether a Feedback is the Reviewer's own. An import may attribute its
 * Feedback to a Widget Reviewer of the same name, so an imported Feedback is
 * nobody's own, whatever Reviewer it carries.
 */
export function isReviewersOwn(
  feedback: { reviewerId: string; origin: string },
  reviewerId: string,
) {
  return feedback.reviewerId === reviewerId && feedback.origin !== "import";
}
