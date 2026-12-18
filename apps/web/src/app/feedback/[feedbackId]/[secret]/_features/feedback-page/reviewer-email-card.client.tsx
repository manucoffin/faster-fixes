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
import { useState, type ReactNode } from "react";
import type { FeedbackPageData } from "../../_types/feedback-page-data";
import { useConfirmReviewerEmail } from "./use-confirm-reviewer-email";
import { useRequestReviewerEmailConfirmation } from "./use-request-reviewer-email-confirmation";
import { useReviewerEmailCardAction } from "./use-reviewer-email-card-action";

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
          description={
            <>
              Get an email when {organizationName} replies to your feedback on{" "}
              {projectDomain}. We send a link to confirm the address first.
            </>
          }
        />
      );
    case "waiting":
      return (
        <WaitingForConfirmation
          feedbackId={feedbackId}
          secret={secret}
          pendingEmail={card.pendingEmail ?? ""}
        />
      );
    case "stopped":
      return (
        <StoppedEmails
          feedbackId={feedbackId}
          secret={secret}
          email={card.email ?? ""}
        />
      );
    case "confirmed":
    case "changed":
      return (
        <ConfirmedAddress
          feedbackId={feedbackId}
          secret={secret}
          card={card}
          organizationName={organizationName}
          projectDomain={projectDomain}
        />
      );
  }
}

type WaitingForConfirmationProps = {
  feedbackId: string;
  secret: string;
  pendingEmail: string;
};

function WaitingForConfirmation({
  feedbackId,
  secret,
  pendingEmail,
}: WaitingForConfirmationProps) {
  const [isReplacing, setIsReplacing] = useState(false);
  const sendAgain = useReviewerEmailCardAction({
    feedbackId,
    secret,
    action: "resend",
  });

  if (isReplacing) {
    return (
      <ReviewerEmailForm
        feedbackId={feedbackId}
        secret={secret}
        description={
          <>
            The link sent to{" "}
            <span className="font-medium text-foreground">{pendingEmail}</span>{" "}
            stops working once you send one to another address.
          </>
        }
        onDone={() => setIsReplacing(false)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-col gap-1">
        <p>
          Confirm your address. We sent a link to{" "}
          <span className="font-medium">{pendingEmail}</span>.
        </p>
        <p className="text-muted-foreground">
          No email is sent until you open it. The link works for 7 days.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={sendAgain.isPending}
          onClick={sendAgain.run}
        >
          Send again
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setIsReplacing(true)}
        >
          Use another address
        </Button>
      </div>
      <CardActionStatus
        errorMessage={sendAgain.errorMessage}
        successMessage={sendAgain.isSuccess ? "We sent the link again." : null}
      />
    </div>
  );
}

type ConfirmedAddressProps = Pick<
  ReviewerEmailCardProps,
  "feedbackId" | "secret" | "organizationName" | "projectDomain"
> & {
  card: FeedbackPageData["emailCard"];
};

function ConfirmedAddress({
  feedbackId,
  secret,
  card,
  organizationName,
  projectDomain,
}: ConfirmedAddressProps) {
  return (
    <div className="flex flex-col gap-3 text-sm">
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
        <PendingChange
          feedbackId={feedbackId}
          secret={secret}
          pendingEmail={card.pendingEmail ?? ""}
        />
      ) : (
        <ChangeAddress
          feedbackId={feedbackId}
          secret={secret}
          email={card.email ?? ""}
        />
      )}
    </div>
  );
}

type ChangeAddressProps = {
  feedbackId: string;
  secret: string;
  email: string;
};

// "Change address" on a confirmed address, which keeps receiving meanwhile,
// and "Stop emails", which erases it at once.
function ChangeAddress({ feedbackId, secret, email }: ChangeAddressProps) {
  const [isChanging, setIsChanging] = useState(false);
  const stop = useReviewerEmailCardAction({
    feedbackId,
    secret,
    action: "remove",
  });

  if (!isChanging) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={stop.isPending}
            onClick={() => setIsChanging(true)}
          >
            Change address
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={stop.isPending}
            onClick={stop.run}
          >
            Stop emails
          </Button>
        </div>
        <CardActionStatus
          errorMessage={stop.errorMessage}
          successMessage={null}
        />
      </div>
    );
  }

  return (
    <ReviewerEmailForm
      feedbackId={feedbackId}
      secret={secret}
      description={
        <>
          Replies keep going to{" "}
          <span className="font-medium text-foreground">{email}</span> until you
          confirm the new address.
        </>
      }
      onDone={() => setIsChanging(false)}
    />
  );
}

type StoppedEmailsProps = {
  feedbackId: string;
  secret: string;
  email: string;
};

// The address used the Stop link of an email: only the Reviewer undoes it.
function StoppedEmails({ feedbackId, secret, email }: StoppedEmailsProps) {
  const turnBackOn = useReviewerEmailCardAction({
    feedbackId,
    secret,
    action: "resume",
  });
  const remove = useReviewerEmailCardAction({
    feedbackId,
    secret,
    action: "remove",
  });
  const isPending = turnBackOn.isPending || remove.isPending;

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>
        Emails are off. You stopped them for{" "}
        <span className="font-medium">{email}</span>.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={turnBackOn.run}
        >
          Turn emails back on
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isPending}
          onClick={remove.run}
        >
          Remove address
        </Button>
      </div>
      <CardActionStatus
        errorMessage={turnBackOn.errorMessage ?? remove.errorMessage}
        successMessage={null}
      />
    </div>
  );
}

type PendingChangeProps = {
  feedbackId: string;
  secret: string;
  pendingEmail: string;
};

// The Changed state: the confirmed address above keeps receiving meanwhile.
function PendingChange({
  feedbackId,
  secret,
  pendingEmail,
}: PendingChangeProps) {
  const sendAgain = useReviewerEmailCardAction({
    feedbackId,
    secret,
    action: "resend",
  });
  const cancel = useReviewerEmailCardAction({
    feedbackId,
    secret,
    action: "cancel",
  });
  const isPending = sendAgain.isPending || cancel.isPending;

  return (
    <div className="flex flex-col gap-3 border-t border-dashed pt-3">
      <p className="text-muted-foreground">
        <span className="font-medium text-foreground">{pendingEmail}</span>{" "}
        waits for its confirmation. We sent a link to it.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={sendAgain.run}
        >
          Send again
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isPending}
          onClick={cancel.run}
        >
          Cancel
        </Button>
      </div>
      <CardActionStatus
        errorMessage={sendAgain.errorMessage ?? cancel.errorMessage}
        successMessage={sendAgain.isSuccess ? "We sent the link again." : null}
      />
    </div>
  );
}

type CardActionStatusProps = {
  errorMessage: string | null;
  successMessage: string | null;
};

function CardActionStatus({
  errorMessage,
  successMessage,
}: CardActionStatusProps) {
  if (errorMessage) {
    return (
      <p role="alert" className="text-xs text-destructive">
        {errorMessage}
      </p>
    );
  }
  if (successMessage) {
    return (
      <p role="status" className="text-xs text-muted-foreground">
        {successMessage}
      </p>
    );
  }
  return null;
}

type ReviewerEmailFormProps = {
  feedbackId: string;
  secret: string;
  description: ReactNode;
  /** Closes the form, after a request or without one. Absent in the Asked state. */
  onDone?: () => void;
};

function ReviewerEmailForm({
  feedbackId,
  secret,
  description,
  onDone,
}: ReviewerEmailFormProps) {
  const { form, onSubmit, isPending } = useRequestReviewerEmailConfirmation({
    feedbackId,
    secret,
    onRequested: onDone,
  });

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">{description}</p>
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
                    autoFocus={onDone !== undefined}
                    {...field}
                  />
                </FormControl>
                <Button type="submit" size="sm" disabled={isPending}>
                  Send confirmation link
                </Button>
                {onDone ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isPending}
                    onClick={onDone}
                  >
                    Cancel
                  </Button>
                ) : null}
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
