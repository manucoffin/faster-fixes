import { PublicMessage } from "@/app/_components/public-message";
import { isStopLinkSecretValid } from "@/app/_domains/project/_helpers/stop-link";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import type { PageParams } from "@/types/next";
import { StopEmailsConfirmation } from "./_features/stop-emails-confirmation.client";

// Opening the page stops nothing, so a mail scanner following the link
// changes nothing: the stop is the confirmation's `POST`. Every link, dead or
// live, shows the same page.
export default async function StopLinkPage({
  params,
}: PageParams<{ reviewerId: string; secret: string }>) {
  const { reviewerId, secret } = await params;

  if (isStopLinkSecretValid(reviewerId, secret)) {
    const rateLimit = await checkRateLimit(reviewerId, "stop-link");
    if (!rateLimit.allowed) return <StopLinkRateLimited />;
  }

  return <StopEmailsConfirmation reviewerId={reviewerId} secret={secret} />;
}

function StopLinkRateLimited() {
  return (
    <PublicMessage
      title="Too many requests"
      description="This link has been used too many times in the last hour. Try again later."
    />
  );
}
