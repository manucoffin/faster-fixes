"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { skipToken, useQuery } from "@tanstack/react-query";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { AlertCircle } from "lucide-react";
import { FeedbackDetailPanel } from "./feedback-detail-panel.client";

const MAX_RETRIES = 3;

type BoardFeedbackPanelProps = {
  projectId: string;
  feedbackId: string | null;
  onClose: () => void;
};

/**
 * The detail Sheet of the Task board. A card carries only what it shows, so
 * the Feedback is read here once its Sheet opens.
 */
export function BoardFeedbackPanel({
  projectId,
  feedbackId,
  onClose,
}: BoardFeedbackPanelProps) {
  const trpc = useTRPC();

  const feedbackQuery = useQuery(
    trpc.authenticated.projects.feedback.getDetail.queryOptions(
      feedbackId ? { projectId, feedbackId } : skipToken,
      {
        // A link to a deleted Feedback says so at once.
        retry: (failureCount, error) =>
          error.data?.code !== "NOT_FOUND" && failureCount < MAX_RETRIES,
      },
    ),
  );
  const gitHubLinkQuery = useQuery(
    trpc.authenticated.projects.github.getLink.queryOptions({ projectId }),
  );
  const linearLinkQuery = useQuery(
    trpc.authenticated.projects.linear.getLink.queryOptions({ projectId }),
  );
  const jiraLinkQuery = useQuery(
    trpc.authenticated.projects.jira.getLink.queryOptions({ projectId }),
  );
  const trelloLinkQuery = useQuery(
    trpc.authenticated.projects.trello.getStoredLink.queryOptions({
      projectId,
    }),
  );

  if (!feedbackId) return null;

  return (
    <FeedbackDetailPanel
      feedback={feedbackQuery.data ?? null}
      fallback={matchQueryStatus(feedbackQuery, {
        Loading: (
          <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_15rem]">
            <div className="flex flex-col gap-5 p-5">
              <Skeleton className="h-7 w-3/4" />
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
            <div className="hidden flex-col gap-4 border-l p-5 lg:flex">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
            <div className="hidden flex-col gap-5 border-l bg-muted/30 p-5 lg:flex lg:pt-12">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </div>
        ),
        Errored: (error) => (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <AlertCircle />
              </EmptyMedia>
              <EmptyTitle>Failed to load feedback</EmptyTitle>
              <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ),
        // Never shown: the panel renders the Feedback itself once it is there.
        Success: () => <></>,
      })}
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      projectId={projectId}
      hasGitHubLink={!!gitHubLinkQuery.data}
      hasLinearLink={!!linearLinkQuery.data}
      hasJiraLink={!!jiraLinkQuery.data}
      hasTrelloLink={!!trelloLinkQuery.data}
    />
  );
}
