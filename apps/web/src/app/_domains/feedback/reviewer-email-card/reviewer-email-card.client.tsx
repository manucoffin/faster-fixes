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
import { useRef, useState, type ReactNode } from "react";
import type { ReviewerEmailCard as ReviewerEmailCardData } from "../_helpers/reviewer-email-card";
import type { ReviewerEmailCardEndpoint } from "./send-reviewer-email-card-request";
import {
  useConfirmReviewerEmail,
  type ReviewerEmailConfirmationLink,
} from "./use-confirm-reviewer-email";
import { useRequestReviewerEmailConfirmation } from "./use-request-reviewer-email-confirmation";
import { useReviewerEmailCardAction } from "./use-reviewer-email-card-action";

/** What the card says once a confirmation link was used. */
export type ConfirmationNotice =
  | { kind: "confirmed"; email: string }
  | { kind: "link-dead" }
  | null;

type ReviewerEmailCardProps = {
  endpoint: ReviewerEmailCardEndpoint;
  /**
   * The calling Reviewer's card. Null for a browser that is not a Reviewer,
   * which sees the card only to confirm a link it was opened from.
   */
  card: ReviewerEmailCardData | null;
  /** A live confirmation link the page was opened from. */
  confirmation: ReviewerEmailConfirmationLink | null;
  confirmationNotice: ConfirmationNotice;
  /** Drops the confirmation link and shows `notice`, or clears it when `null`. */
  onConfirmationEnded: (notice: ConfirmationNotice) => void;
  organizationName: string;
  /** What the address covers, after "on": the Project's domain, or "this video". */
  scope: string;
};

/**
 * Where the Reviewer gives the address replies are emailed to, on the
 * Feedback page and the Share link page. Absent when there is nothing to
 * show or confirm, as when the Project sends no email.
 */
export function ReviewerEmailCard({
  endpoint,
  card,
  confirmation,
  confirmationNotice,
  onConfirmationEnded,
  organizationName,
  scope,
}: ReviewerEmailCardProps) {
  const cardRef = useRef<HTMLElement>(null);

  // No address is asked for while the Project sends no email.
  const shownCard =
    card === null || (card.state === "asked" && !card.sendsEmails)
      ? null
      : card;

  if (
    confirmation === null &&
    confirmationNotice === null &&
    shownCard === null
  ) {
    return null;
  }

  const cardEndpoint: ReviewerEmailCardEndpoint = {
    ...endpoint,
    onActed: async (answer) => {
      // The notice describes the state this act just replaced.
      onConfirmationEnded(null);
      await endpoint.onActed(answer);
      // The button that had the focus is gone with the previous state.
      cardRef.current?.focus();
    },
  };

  function endConfirmation(notice: ConfirmationNotice) {
    onConfirmationEnded(notice);
    cardRef.current?.focus();
  }

  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      aria-labelledby="replies-by-email"
      className="flex flex-col gap-3 rounded-lg border p-4 outline-none"
    >
      <h2 id="replies-by-email" className="text-sm font-semibold">
        Replies by email
      </h2>
      <div aria-live="polite" className="flex flex-col gap-3">
        <ConfirmationNoticeLine
          notice={confirmationNotice}
          canEnterAddress={shownCard !== null}
        />
        {confirmation !== null ? (
          <ReviewerEmailConfirmation
            endpoint={cardEndpoint}
            confirmation={confirmation}
            onConfirmationEnded={endConfirmation}
            scope={scope}
          />
        ) : null}
        {confirmation === null && shownCard !== null ? (
          <ReviewerEmailCardBody
            endpoint={cardEndpoint}
            card={shownCard}
            organizationName={organizationName}
            scope={scope}
          />
        ) : null}
      </div>
      {card === null || card.sendsEmails ? null : (
        <p className="text-sm text-muted-foreground">
          {organizationName} is not sending emails at the moment.
        </p>
      )}
    </section>
  );
}

type ConfirmationNoticeLineProps = {
  notice: ConfirmationNotice;
  /** Whether the card below takes an address. */
  canEnterAddress: boolean;
};

function ConfirmationNoticeLine({
  notice,
  canEnterAddress,
}: ConfirmationNoticeLineProps) {
  if (notice === null) return null;
  if (notice.kind === "link-dead") {
    return (
      <p className="text-sm text-muted-foreground">
        This confirmation link no longer works.
        {canEnterAddress ? " Enter your address again." : null}
      </p>
    );
  }
  return (
    <p className="text-sm font-medium text-success">
      Email address confirmed. Replies are sent to {notice.email}.
    </p>
  );
}

type ReviewerEmailConfirmationProps = Pick<
  ReviewerEmailCardProps,
  "endpoint" | "onConfirmationEnded" | "scope"
> & {
  confirmation: NonNullable<ReviewerEmailCardProps["confirmation"]>;
};

// Opening the email's link confirmed nothing: this button does.
function ReviewerEmailConfirmation({
  endpoint,
  confirmation,
  onConfirmationEnded,
  scope,
}: ReviewerEmailConfirmationProps) {
  const { confirm, isPending, errorMessage } = useConfirmReviewerEmail({
    endpoint,
    confirmation,
    onConfirmed: (email) => onConfirmationEnded({ kind: "confirmed", email }),
    onLinkDead: () => onConfirmationEnded({ kind: "link-dead" }),
  });

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>
        Confirm <span className="font-medium">{confirmation.email}</span> to get
        replies on {scope} by email.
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
  "endpoint" | "organizationName" | "scope"
> & {
  card: ReviewerEmailCardData;
};

function ReviewerEmailCardBody({
  endpoint,
  card,
  organizationName,
  scope,
}: ReviewerEmailCardBodyProps) {
  switch (card.state) {
    case "asked":
      return (
        <ReviewerEmailForm
          endpoint={endpoint}
          description={
            <>
              Get an email when {organizationName} replies to your feedback on{" "}
              {scope}. We send a link to confirm the address first.
            </>
          }
        />
      );
    case "waiting":
      return (
        <WaitingForConfirmation
          // Another address starts over, without "We sent the link again."
          key={card.pendingEmail}
          endpoint={endpoint}
          pendingEmail={card.pendingEmail ?? ""}
        />
      );
    case "stopped":
      return <StoppedEmails endpoint={endpoint} email={card.email ?? ""} />;
    case "confirmed":
    case "changed":
      return (
        <ConfirmedAddress
          endpoint={endpoint}
          card={card}
          organizationName={organizationName}
          scope={scope}
        />
      );
  }
}

type WaitingForConfirmationProps = {
  endpoint: ReviewerEmailCardEndpoint;
  pendingEmail: string;
};

function WaitingForConfirmation({
  endpoint,
  pendingEmail,
}: WaitingForConfirmationProps) {
  const [isReplacing, setIsReplacing] = useState(false);
  const sendAgain = useReviewerEmailCardAction({
    endpoint,
    action: "resend",
  });

  if (isReplacing) {
    return (
      <ReviewerEmailForm
        endpoint={endpoint}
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
  "endpoint" | "organizationName" | "scope"
> & {
  card: ReviewerEmailCardData;
};

function ConfirmedAddress({
  endpoint,
  card,
  organizationName,
  scope,
}: ConfirmedAddressProps) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>
        Replies on {scope} are sent to{" "}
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
          key={card.pendingEmail}
          endpoint={endpoint}
          pendingEmail={card.pendingEmail ?? ""}
        />
      ) : (
        <ChangeAddress endpoint={endpoint} email={card.email ?? ""} />
      )}
    </div>
  );
}

type ChangeAddressProps = {
  endpoint: ReviewerEmailCardEndpoint;
  email: string;
};

// "Change address" on a confirmed address, which keeps receiving meanwhile,
// and "Stop emails", which erases it at once.
function ChangeAddress({ endpoint, email }: ChangeAddressProps) {
  const [isChanging, setIsChanging] = useState(false);
  const stop = useReviewerEmailCardAction({
    endpoint,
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
      endpoint={endpoint}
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
  endpoint: ReviewerEmailCardEndpoint;
  email: string;
};

// The address used the Stop link of an email: only the Reviewer undoes it.
function StoppedEmails({ endpoint, email }: StoppedEmailsProps) {
  const turnBackOn = useReviewerEmailCardAction({
    endpoint,
    action: "resume",
  });
  const remove = useReviewerEmailCardAction({
    endpoint,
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
  endpoint: ReviewerEmailCardEndpoint;
  pendingEmail: string;
};

// The Changed state: the confirmed address above keeps receiving meanwhile.
function PendingChange({ endpoint, pendingEmail }: PendingChangeProps) {
  const sendAgain = useReviewerEmailCardAction({
    endpoint,
    action: "resend",
  });
  const cancel = useReviewerEmailCardAction({
    endpoint,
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
    return <p className="text-xs text-muted-foreground">{successMessage}</p>;
  }
  return null;
}

type ReviewerEmailFormProps = {
  endpoint: ReviewerEmailCardEndpoint;
  description: ReactNode;
  /** Closes the form, after a request or without one. Absent in the Asked state. */
  onDone?: () => void;
};

function ReviewerEmailForm({
  endpoint,
  description,
  onDone,
}: ReviewerEmailFormProps) {
  const { form, onSubmit, isPending } = useRequestReviewerEmailConfirmation({
    endpoint,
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
                    // Wraps the buttons under it rather than shrinking.
                    className="min-w-48 flex-1"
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
                    onClick={(event) => {
                      // This button goes with the form: the card keeps the focus.
                      event.currentTarget.closest("section")?.focus();
                      onDone();
                    }}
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
