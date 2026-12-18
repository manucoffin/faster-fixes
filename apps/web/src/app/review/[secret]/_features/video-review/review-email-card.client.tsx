"use client";

import type { ReviewerEmailCard as ReviewerEmailCardData } from "@/app/_domains/feedback/_helpers/reviewer-email-card";
import {
  type ConfirmationNotice,
  ReviewerEmailCard,
} from "@/app/_domains/feedback/reviewer-email-card/reviewer-email-card.client";
import type { ReviewerEmailCardEndpoint } from "@/app/_domains/feedback/reviewer-email-card/send-reviewer-email-card-request";
import { useQueryClient } from "@tanstack/react-query";
import { readReviewerIdentity } from "../../_helpers/reviewer-identity";
import type {
  ReviewEmailConfirmationParams,
  ReviewPageData,
} from "../../_types/review-page-data";
import { getReviewPageQueryKey } from "./use-review-page-query";

type ReviewEmailCardProps = {
  secret: string;
  data: ReviewPageData;
  /** The confirmation link the page was opened from, until it is used. */
  confirmation: ReviewEmailConfirmationParams | null;
  confirmationNotice: ConfirmationNotice;
  onConfirmationEnded: (notice: NonNullable<ConfirmationNotice>) => void;
};

/**
 * The "Replies by email" card of the Share link page, for the browser's own
 * Reviewer. A browser that is not a Reviewer sees it only to confirm the link
 * it was opened from, and does not become the Reviewer by confirming.
 */
export function ReviewEmailCard({
  secret,
  data,
  confirmation,
  confirmationNotice,
  onConfirmationEnded,
}: ReviewEmailCardProps) {
  const queryClient = useQueryClient();
  const queryKey = getReviewPageQueryKey(secret);

  // Reading the page again would sign a new playback URL and reload the
  // Video: each act answers the card's new state instead.
  function setEmailCard(emailCard: ReviewerEmailCardData) {
    queryClient.setQueryData<ReviewPageData | null>(queryKey, (page) =>
      page?.reviewer
        ? { ...page, reviewer: { ...page.reviewer, emailCard } }
        : page,
    );
  }

  const endpoint: ReviewerEmailCardEndpoint = {
    url: (path) => `/api/v1/review/${encodeURIComponent(secret)}/${path}`,
    headers: (): Record<string, string> => {
      const reviewerSecret = readReviewerIdentity(
        window.localStorage,
        data.video.id,
      )?.secret;
      return reviewerSecret ? { "x-reviewer-token": reviewerSecret } : {};
    },
    onActed: (answer) => {
      const emailCard = (answer as { emailCard?: ReviewerEmailCardData } | null)
        ?.emailCard;
      if (emailCard) setEmailCard(emailCard);
    },
  };

  function endConfirmation(notice: NonNullable<ConfirmationNotice>) {
    if (
      notice.kind === "confirmed" &&
      data.reviewer !== null &&
      data.reviewer.id === confirmation?.reviewerId
    ) {
      setEmailCard({
        state: "confirmed",
        email: notice.email,
        pendingEmail: null,
        addedByOrganization: false,
        sendsEmails: data.sendsReviewerEmails,
      });
    }
    onConfirmationEnded(notice);
  }

  const liveConfirmation =
    confirmation !== null &&
    data.emailConfirmation !== null &&
    data.emailConfirmation !== "invalid"
      ? {
          secret: confirmation.secret,
          email: data.emailConfirmation.email,
          reviewerId: confirmation.reviewerId,
        }
      : null;

  return (
    <ReviewerEmailCard
      endpoint={endpoint}
      card={data.reviewer?.emailCard ?? null}
      confirmation={liveConfirmation}
      confirmationNotice={
        confirmation !== null && data.emailConfirmation === "invalid"
          ? { kind: "link-dead" }
          : confirmationNotice
      }
      onConfirmationEnded={endConfirmation}
      organizationName={data.organization.name}
      scope="this video"
    />
  );
}
