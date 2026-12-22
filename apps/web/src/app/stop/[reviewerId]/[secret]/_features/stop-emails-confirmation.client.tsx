"use client";

import { PublicMessage } from "@/app/_components/public-message";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";

class StopLinkRequestError extends Error {
  constructor(readonly rateLimited: boolean) {
    super(
      rateLimited
        ? "This link has been used too many times in the last hour. Try again later."
        : "Something went wrong. Try again.",
    );
  }
}

// Posts to the Stop link itself, as a mail client's one-click button does.
async function postStopLink(reviewerId: string, secret: string) {
  const response = await fetch(
    `/stop/${encodeURIComponent(reviewerId)}/${encodeURIComponent(secret)}`,
    { method: "POST", cache: "no-store" },
  );
  if (!response.ok) throw new StopLinkRequestError(response.status === 429);
}

type StopEmailsConfirmationProps = {
  reviewerId: string;
  secret: string;
};

export function StopEmailsConfirmation({
  reviewerId,
  secret,
}: StopEmailsConfirmationProps) {
  const stopMutation = useMutation({
    mutationFn: () => postStopLink(reviewerId, secret),
  });

  if (stopMutation.isSuccess) {
    return (
      <PublicMessage
        title="Emails stopped"
        description="This address will receive no more emails about your feedback. You can turn them back on from your feedback page or the video's review page."
      />
    );
  }

  if (
    stopMutation.error instanceof StopLinkRequestError &&
    stopMutation.error.rateLimited
  ) {
    return (
      <PublicMessage
        title="Too many requests"
        description={stopMutation.error.message}
      />
    );
  }

  return (
    <PublicMessage
      title="Stop these emails?"
      description="You will receive no more emails about your feedback: no invitations, no replies, no updates."
    >
      <div className="flex flex-col items-center gap-3">
        <Button
          onClick={() => stopMutation.mutate()}
          disabled={stopMutation.isPending}
        >
          {stopMutation.isPending ? "Stopping..." : "Stop emails"}
        </Button>
        {stopMutation.isError && (
          <p className="text-sm text-destructive">
            {stopMutation.error.message}
          </p>
        )}
      </div>
    </PublicMessage>
  );
}
