import type { PageParams } from "@/types/next";
import { VideoReview } from "./_features/video-review/video-review.client";

// Only the shell: the review surface reads everything from the review API, so
// the page and the API answer a replaced link the same way.
export default async function ReviewPage({
  params,
  searchParams,
}: PageParams<{ secret: string }>) {
  const [{ secret }, { feedback, reviewer, confirm }] = await Promise.all([
    params,
    searchParams,
  ]);

  return (
    <VideoReview
      secret={secret}
      initialFeedbackId={typeof feedback === "string" ? feedback : null}
      // Set by the button of a confirmation email.
      initialConfirmation={
        typeof reviewer === "string" && typeof confirm === "string"
          ? { reviewerId: reviewer, secret: confirm }
          : null
      }
    />
  );
}
