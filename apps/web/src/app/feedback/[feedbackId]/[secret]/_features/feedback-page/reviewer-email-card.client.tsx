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
import { useRequestReviewerEmailConfirmation } from "./use-request-reviewer-email-confirmation";

type ReviewerEmailCardProps = {
  feedbackId: string;
  secret: string;
  card: FeedbackPageData["emailCard"];
  organizationName: string;
  projectDomain: string;
};

/**
 * Where the Reviewer gives the address replies are emailed to. Absent when
 * the Project sends no email and there is no address to show.
 */
export function ReviewerEmailCard({
  feedbackId,
  secret,
  card,
  organizationName,
  projectDomain,
}: ReviewerEmailCardProps) {
  if (card.state === "asked" && !card.sendsEmails) return null;

  return (
    <section
      aria-labelledby="replies-by-email"
      className="flex flex-col gap-3 rounded-lg border p-4"
    >
      <h2 id="replies-by-email" className="text-sm font-semibold">
        Replies by email
      </h2>
      <ReviewerEmailCardBody
        feedbackId={feedbackId}
        secret={secret}
        card={card}
        organizationName={organizationName}
        projectDomain={projectDomain}
      />
      {card.sendsEmails ? null : (
        <p className="text-sm text-muted-foreground">
          {organizationName} is not sending emails at the moment.
        </p>
      )}
    </section>
  );
}

function ReviewerEmailCardBody({
  feedbackId,
  secret,
  card,
  organizationName,
  projectDomain,
}: ReviewerEmailCardProps) {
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
