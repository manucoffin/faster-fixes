"use client";

import { Button } from "@workspace/ui/components/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import type { FeedbackPageData } from "../../_types/feedback-page-data";
import { useConfirmReviewerEmail } from "./use-confirm-reviewer-email";
import { useRequestReviewerEmailConfirmation } from "./use-request-reviewer-email-confirmation";

/** What the card says once a confirmation link was used. */
export type ConfirmationNotice =
  | { kind: "confirmed"; email: string }
  | { kind: "link-dead" }
  | null;

type ReviewerEmailCardProps = {
  feedbackId: string;
  secret: string;
  card: FeedbackPageData["emailCard"];
  /** A live confirmation link the page was opened from. */
  confirmation: { secret: string; email: string } | null;
  confirmationNotice: ConfirmationNotice;
  onConfirmationEnded: (notice: NonNullable<ConfirmationNotice>) => void;
  organizationName: string;
  projectDomain: string;
};

/**
 * Where the Reviewer gives the address replies are emailed to. Absent when
 * the Project sends no email and there is nothing to show or confirm.
 */
export function ReviewerEmailCard({
  feedbackId,
  secret,
  card,
  confirmation,
  confirmationNotice,
  onConfirmationEnded,
  organizationName,
  projectDomain,
}: ReviewerEmailCardProps) {
  if (
    card.state === "asked" &&
    !card.sendsEmails &&
    confirmation === null &&
    confirmationNotice === null
  ) {
    return null;
  }

  return (
    <section
      aria-labelledby="replies-by-email"
      className="flex flex-col gap-3 rounded-lg border p-4"
    >
      <h2 id="replies-by-email" className="text-sm font-semibold">
        Replies by email
      </h2>
      <ConfirmationNoticeLine notice={confirmationNotice} />
      {confirmation === null ? (
        <ReviewerEmailCardBody
          feedbackId={feedbackId}
          secret={secret}
          card={card}
          organizationName={organizationName}
          projectDomain={projectDomain}
        />
      ) : (
        <ReviewerEmailConfirmation
          feedbackId={feedbackId}
          secret={secret}
          confirmation={confirmation}
          onConfirmationEnded={onConfirmationEnded}
          projectDomain={projectDomain}
        />
      )}
      {card.sendsEmails ? null : (
        <p className="text-sm text-muted-foreground">
          {organizationName} is not sending emails at the moment.
        </p>
      )}
    </section>
  );
}

type ConfirmationNoticeLineProps = { notice: ConfirmationNotice };

function ConfirmationNoticeLine({ notice }: ConfirmationNoticeLineProps) {
  if (notice === null) return null;
  if (notice.kind === "link-dead") {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        This confirmation link no longer works. Enter your address again.
      </p>
    );
  }
  return (
    <p role="status" className="text-sm font-medium text-success">
      Email address confirmed. Replies are sent to {notice.email}.
    </p>
  );
}

type ReviewerEmailConfirmationProps = Pick<
  ReviewerEmailCardProps,
  "feedbackId" | "secret" | "onConfirmationEnded" | "projectDomain"
> & {
  confirmation: NonNullable<ReviewerEmailCardProps["confirmation"]>;
};

// Opening the email's link confirmed nothing: this button does.
function ReviewerEmailConfirmation({
  feedbackId,
  secret,
  confirmation,
  onConfirmationEnded,
  projectDomain,
}: ReviewerEmailConfirmationProps) {
  const { confirm, isPending, errorMessage } = useConfirmReviewerEmail({
    feedbackId,
    secret,
    confirmation: confirmation.secret,
    onConfirmed: (email) => onConfirmationEnded({ kind: "confirmed", email }),
    onLinkDead: () => onConfirmationEnded({ kind: "link-dead" }),
  });

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>
        Confirm <span className="font-medium">{confirmation.email}</span> to get
        replies on {projectDomain} by email.
      </p>
      <div>
        <Button type="button" size="sm" disabled={isPending} onClick={confirm}>
          Confirm email address
        </Button>
      </div>
      {errorMessage ? (
        <p role="alert" className="text-xs text-destructive">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}

type ReviewerEmailCardBodyProps = Pick<
  ReviewerEmailCardProps,
  "feedbackId" | "secret" | "card" | "organizationName" | "projectDomain"
>;

function ReviewerEmailCardBody({
  feedbackId,
  secret,
  card,
  organizationName,
  projectDomain,
}: ReviewerEmailCardBodyProps) {
  switch (card.state) {
    case "asked":
      return (
        <ReviewerEmailForm
          feedbackId={feedbackId}
          secret={secret}
          organizationName={organizationName}
          projectDomain={projectDomain}
        />
      );
    case "waiting":
      return (
        <div className="flex flex-col gap-1 text-sm">
          <p>
            Confirm your address. We sent a link to{" "}
            <span className="font-medium">{card.pendingEmail}</span>.
          </p>
          <p className="text-muted-foreground">
            No email is sent until you open it. The link works for 7 days.
          </p>
        </div>
      );
    case "stopped":
      return (
        <p className="text-sm">
          Emails are off. You stopped them for{" "}
          <span className="font-medium">{card.email}</span>.
        </p>
      );
    case "confirmed":
    case "changed":
      return (
        <div className="flex flex-col gap-2 text-sm">
          <p>
            Replies on {projectDomain} are sent to{" "}
            <span className="font-medium">{card.email}</span>.
            {card.addedByOrganization ? (
              <span className="text-muted-foreground">
                {" "}
                Added by {organizationName}.
              </span>
            ) : null}
          </p>
          {card.state === "changed" ? (
            <p className="border-t border-dashed pt-2 text-muted-foreground">
              <span className="font-medium text-foreground">
                {card.pendingEmail}
              </span>{" "}
              waits for its confirmation.
            </p>
          ) : null}
        </div>
      );
  }
}

type ReviewerEmailFormProps = {
  feedbackId: string;
  secret: string;
  organizationName: string;
  projectDomain: string;
};

function ReviewerEmailForm({
  feedbackId,
  secret,
  organizationName,
  projectDomain,
}: ReviewerEmailFormProps) {
  const { form, onSubmit, isPending } = useRequestReviewerEmailConfirmation({
    feedbackId,
    secret,
  });

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          Get an email when {organizationName} replies to your feedback on{" "}
          {projectDomain}. We send a link to confirm the address first.
        </p>
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="sr-only">Email address</FormLabel>
              <div className="flex flex-wrap gap-2">
                <FormControl>
                  <Input
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="min-w-0 flex-1"
                    disabled={isPending}
                    {...field}
                  />
                </FormControl>
                <Button type="submit" size="sm" disabled={isPending}>
                  Send confirmation link
                </Button>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        {form.formState.errors.root ? (
          <p role="alert" className="text-xs text-destructive">
            {form.formState.errors.root.message}
          </p>
        ) : null}
      </form>
    </Form>
  );
}
