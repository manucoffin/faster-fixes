import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { FeedbackPageData } from "../../_types/feedback-page-data";

/** A refusal of the Feedback page's route, carrying its code. */
export class FeedbackPageRequestError extends Error {
  constructor(
    message: string,
    readonly code: string | null,
  ) {
    super(message);
    this.name = "FeedbackPageRequestError";
  }
}

/**
 * The Feedback page's read. Resolves to null when the link no longer opens
 * the Feedback, so the page renders that as its empty state.
 */
async function fetchFeedbackPage(
  feedbackId: string,
  secret: string,
  confirmation: string | null,
): Promise<FeedbackPageData | null> {
  const query =
    confirmation === null
      ? ""
      : `?${new URLSearchParams({ confirm: confirmation }).toString()}`;
  const response = await fetch(
    `/api/v1/feedback-link/${encodeURIComponent(feedbackId)}/${encodeURIComponent(secret)}${query}`,
    { cache: "no-store" },
  );

  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return body as FeedbackPageData;

  const error = body as { error?: string; code?: string } | null;
  if (error?.code === "link_not_found") return null;
  throw new FeedbackPageRequestError(
    error?.error ?? "Something went wrong. Please try again.",
    error?.code ?? null,
  );
}

/**
 * `confirmation` is the secret of a confirmation email the page was opened
 * from: the read then says which address it would confirm.
 */
export function useFeedbackPageQuery(
  feedbackId: string,
  secret: string,
  confirmation: string | null,
) {
  return useQuery({
    queryKey: ["feedback-page", feedbackId, secret, confirmation],
    queryFn: () => fetchFeedbackPage(feedbackId, secret, confirmation),
    // Dropping the confirmation secret reads the page again: keep showing it.
    placeholderData: keepPreviousData,
    // A refused read is final for the hour: retrying only spends the limit.
    retry: false,
    refetchOnWindowFocus: false,
  });
}
