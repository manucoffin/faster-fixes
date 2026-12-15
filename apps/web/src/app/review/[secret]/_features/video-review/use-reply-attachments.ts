import { useAttachmentUploads } from "@/app/_domains/feedback/attachment-upload/use-attachment-uploads";
import { readReviewerIdentity } from "../../_helpers/reviewer-identity";
import { ReviewRequestError, sendReviewRequest } from "./send-review-request";

/**
 * The files the Reviewer who owns a Feedback adds to a Reply under it,
 * uploaded through the Share link page's two upload routes as that Reviewer.
 */
export function useReplyAttachments({
  secret,
  videoId,
  feedbackId,
}: {
  secret: string;
  videoId: string;
  feedbackId: string;
}) {
  const path = `/feedbacks/${encodeURIComponent(feedbackId)}/attachments`;

  function post<T>(suffix: string, body?: unknown) {
    const identity = readReviewerIdentity(window.localStorage, videoId);
    return sendReviewRequest<T>(secret, `${path}${suffix}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(identity ? { "x-reviewer-token": identity.secret } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  return useAttachmentUploads({
    reserve: (file) =>
      post<{ attachmentId: string; uploadUrl: string }>("", file),
    // A failed completion, a content that does not match its type included,
    // gets the neutral sentence naming the file.
    complete: (attachmentId) =>
      post(`/${encodeURIComponent(attachmentId)}/complete`).catch(() => {
        throw new Error("The upload could not be completed.");
      }),
    // Only a refused declaration has its own sentence, the type or the size;
    // anything else, a full Attachment storage included, is the neutral one.
    toRefusal: (error) =>
      error instanceof ReviewRequestError && error.code === "invalid_request"
        ? error.message
        : null,
  });
}
