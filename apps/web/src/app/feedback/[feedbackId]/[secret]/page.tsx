import { findLinkedFeedback } from "@/app/_domains/feedback/_services/find-linked-feedback";
import type { PageParams } from "@/types/next";
import { notFound } from "next/navigation";
import { FeedbackPage } from "./_features/feedback-page/feedback-page.client";

// Checks the link before anything streams, so a dead one answers 404; the
// content itself comes from the Feedback page's route, which is rate limited.
export default async function FeedbackLinkPage({
  params,
  searchParams,
}: PageParams<{ feedbackId: string; secret: string }>) {
  const { feedbackId, secret } = await params;
  // Set by the button of a confirmation email.
  const { confirm } = await searchParams;

  const feedback = await findLinkedFeedback({ feedbackId, secret });
  if (!feedback) notFound();

  return (
    <FeedbackPage
      feedbackId={feedbackId}
      secret={secret}
      confirmation={typeof confirm === "string" ? confirm : null}
    />
  );
}
