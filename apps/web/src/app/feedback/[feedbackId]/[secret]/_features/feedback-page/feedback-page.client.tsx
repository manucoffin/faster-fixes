"use client";

import { AppLogo } from "@/app/_components/app-logo";
import { PublicMessage } from "@/app/_components/public-message";
import { AttachmentList } from "@/app/_domains/feedback/_components/attachment-list.client";
import { CommentMarkdown } from "@/app/_domains/feedback/_components/comment-markdown";
import { FeedbackStatusPill } from "@/app/_domains/feedback/_components/feedback-status-pill";
import {
  type ConfirmationNotice,
  ReviewerEmailCard,
} from "@/app/_domains/feedback/reviewer-email-card/reviewer-email-card.client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ExternalLink } from "lucide-react";
import { useState, type ReactNode } from "react";
import { FeedbackLinkNotFound } from "../../../../_components/feedback-link-not-found";
import { getFeedbackSiteLink } from "../../_helpers/feedback-site-link";
import type { FeedbackPageData } from "../../_types/feedback-page-data";
import { FeedbackPageReplyForm } from "./feedback-page-reply-form.client";
import {
  FeedbackPageRequestError,
  useFeedbackPageQuery,
} from "./use-feedback-page-query";

type FeedbackPageProps = {
  feedbackId: string;
  secret: string;
  /** The secret of the confirmation email the page was opened from. */
  confirmation: string | null;
};

export function FeedbackPage({
  feedbackId,
  secret,
  confirmation: initialConfirmation,
}: FeedbackPageProps) {
  const [confirmation, setConfirmation] = useState(initialConfirmation);
  const [confirmationNotice, setConfirmationNotice] =
    useState<ConfirmationNotice>(null);
  const feedbackPageQuery = useFeedbackPageQuery(
    feedbackId,
    secret,
    confirmation,
  );

  // Once used or left behind by another act, the confirmation secret leaves the
  // address bar, and the page reads itself again without it.
  function endConfirmation(notice: ConfirmationNotice) {
    setConfirmationNotice(notice);
    setConfirmation(null);
    window.history.replaceState(null, "", window.location.pathname);
  }

  return matchQueryStatus(feedbackPageQuery, {
    Loading: (
      <FeedbackPageShell organizationName={null}>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="aspect-video w-full rounded-lg" />
      </FeedbackPageShell>
    ),
    Errored: (error) =>
      error instanceof FeedbackPageRequestError &&
      error.code === "rate_limited" ? (
        <FeedbackPageShell organizationName={null}>
          <PublicMessage
            title="Too many requests"
            description="This link has been opened too many times in the last hour. Try again later."
          />
        </FeedbackPageShell>
      ) : (
        <FeedbackPageShell organizationName={null}>
          <PublicMessage
            title="Failed to load the Feedback"
            description={getErrorMessage(error)}
          />
        </FeedbackPageShell>
      ),
    Empty: <FeedbackLinkNotFound />,
    Success: ({ data }) => (
      <FeedbackPageContent
        data={data}
        feedbackId={feedbackId}
        secret={secret}
        confirmation={confirmation}
        confirmationNotice={
          confirmation !== null && data.emailConfirmation === "invalid"
            ? { kind: "link-dead" }
            : confirmationNotice
        }
        onConfirmationEnded={endConfirmation}
      />
    ),
  });
}

type FeedbackPageContentProps = {
  data: FeedbackPageData;
  feedbackId: string;
  secret: string;
  confirmation: string | null;
  confirmationNotice: ConfirmationNotice;
  onConfirmationEnded: (notice: ConfirmationNotice) => void;
};

function FeedbackPageContent({
  data,
  feedbackId,
  secret,
  confirmation,
  confirmationNotice,
  onConfirmationEnded,
}: FeedbackPageContentProps) {
  const queryClient = useQueryClient();
  const { feedback } = data;
  const siteLink = feedback.pageUrl
    ? getFeedbackSiteLink(feedback.pageUrl, feedback.id)
    : null;

  return (
    <FeedbackPageShell organizationName={data.organization.name}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Your Feedback</h1>
        <FeedbackStatusPill status={feedback.status} className="text-xs" />
      </div>

      {feedback.description ? (
        <p className="text-sm leading-relaxed whitespace-pre-wrap">
          {feedback.description}
        </p>
      ) : null}

      <AttachmentList attachments={feedback.attachments} />

      {feedback.screenshotUrl ? (
        <a
          href={feedback.screenshotUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="block overflow-hidden rounded-lg border bg-muted"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- Screenshots come from the deployment's own storage host, which is not in the static remotePatterns allowlist */}
          <img
            src={feedback.screenshotUrl}
            alt="Screenshot of the page"
            className="w-full object-contain"
          />
        </a>
      ) : null}

      {feedback.pageUrl ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
          <span className="min-w-0 truncate text-sm text-muted-foreground">
            {feedback.pageUrl}
          </span>
          {siteLink ? (
            <Button asChild variant="outline" size="sm">
              {/* The page may have moved since: the link is not checked. */}
              <a href={siteLink} target="_blank" rel="noreferrer noopener">
                <ExternalLink className="size-3.5" />
                Open on the site
              </a>
            </Button>
          ) : null}
        </div>
      ) : null}

      <ReviewerEmailCard
        endpoint={{
          url: (path) =>
            `/api/v1/feedback-link/${encodeURIComponent(feedbackId)}/${encodeURIComponent(secret)}/${path}`,
          headers: () => ({}),
          onActed: () =>
            queryClient.invalidateQueries({
              queryKey: ["feedback-page", feedbackId, secret],
            }),
        }}
        card={data.emailCard}
        confirmation={
          confirmation !== null &&
          data.emailConfirmation !== null &&
          data.emailConfirmation !== "invalid"
            ? { secret: confirmation, email: data.emailConfirmation.email }
            : null
        }
        confirmationNotice={confirmationNotice}
        onConfirmationEnded={onConfirmationEnded}
        organizationName={data.organization.name}
        scope={data.project.domain}
      />

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Replies</h2>
        {data.replies.length > 0 ? (
          <ol className="flex flex-col gap-3">
            {data.replies.map((reply) => (
              <li key={reply.id}>
                <FeedbackPageReply reply={reply} />
              </li>
            ))}
          </ol>
        ) : null}
        <FeedbackPageReplyForm feedbackId={feedbackId} secret={secret} />
      </section>
    </FeedbackPageShell>
  );
}

type FeedbackPageReplyProps = {
  reply: FeedbackPageData["replies"][number];
};

function FeedbackPageReply({ reply }: FeedbackPageReplyProps) {
  const createdAt = new Date(reply.createdAt);

  return (
    <article
      className={cn(
        "flex flex-col gap-1.5 rounded-lg border px-3 py-2",
        reply.author.kind === "reviewer" ? "bg-muted/50" : "bg-background",
      )}
    >
      <header className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          {reply.author.kind === "reviewer" ? "You" : reply.author.name}
        </span>
        <time
          dateTime={createdAt.toISOString()}
          title={createdAt.toLocaleString()}
        >
          {format(createdAt, "PP, p")}
        </time>
      </header>
      {reply.body ? <CommentMarkdown body={reply.body} /> : null}
      <AttachmentList attachments={reply.attachments} className="pt-0.5" />
    </article>
  );
}

type FeedbackPageShellProps = {
  organizationName: string | null;
  children: ReactNode;
};

function FeedbackPageShell({
  organizationName,
  children,
}: FeedbackPageShellProps) {
  return (
    <>
      <header className="mx-auto flex w-full max-w-2xl items-center gap-3 border-b py-4">
        <AppLogo className="text-base" />
        {organizationName ? (
          <>
            <span className="text-muted-foreground">/</span>
            <span className="truncate text-sm font-medium">
              {organizationName}
            </span>
          </>
        ) : null}
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-8">
        {children}
      </main>
    </>
  );
}
