import { useAttachmentUploads } from "@/app/_domains/feedback/attachment-upload/use-attachment-uploads";
import { FeedbackPageRequestError } from "./use-feedback-page-query";

async function postFeedbackPage<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json: unknown = await response.json().catch(() => null);
  if (response.ok) return json as T;

  const error = json as { error?: string; code?: string } | null;
  throw new FeedbackPageRequestError(
    error?.error ?? "Something went wrong. Please try again.",
    error?.code ?? null,
  );
}

/**
 * The files the link's Reviewer adds to a Reply, uploaded through the
 * Feedback page's two upload routes.
 */
export function useFeedbackPageAttachments({
  feedbackId,
  secret,
}: {
  feedbackId: string;
  secret: string;
}) {
  const base = `/api/v1/feedback-link/${encodeURIComponent(feedbackId)}/${encodeURIComponent(secret)}/attachments`;

  return useAttachmentUploads({
    reserve: (file) =>
      postFeedbackPage<{ attachmentId: string; uploadUrl: string }>(base, file),
    // A failed completion, a content that does not match its type included,
    // gets the neutral sentence naming the file.
    complete: (attachmentId) =>
      postFeedbackPage(
        `${base}/${encodeURIComponent(attachmentId)}/complete`,
      ).catch(() => {
        throw new Error("The upload could not be completed.");
      }),
    // Only a refused declaration has its own sentence, the type or the size;
    // anything else, a full Attachment storage included, is the neutral one.
    toRefusal: (error) =>
      error instanceof FeedbackPageRequestError &&
      (error.code === "BAD_REQUEST" || error.code === "invalid_request")
        ? error.message
        : null,
  });
}
