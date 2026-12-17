import type { ReviewerIdentity } from "./visitor-identity.js";

/**
 * Sends the comment form in the order a first Feedback needs: the Reviewer,
 * then the files held until Submit, then the Feedback. Each step resumes on a
 * retry: an accepted identity is not created again, and an uploaded file is
 * not sent again.
 */
export async function submitComment<T>({
  identity,
  uploadAttachments,
  createFeedback,
}: {
  identity: Pick<ReviewerIdentity, "ensure" | "name">;
  /** Uploads what the form still holds and resolves with every file's id. */
  uploadAttachments: () => Promise<string[]>;
  createFeedback: (token: string, attachmentIds: string[]) => Promise<T>;
}) {
  const token = await identity.ensure(identity.name);
  const attachmentIds = await uploadAttachments();
  return createFeedback(token, attachmentIds);
}
