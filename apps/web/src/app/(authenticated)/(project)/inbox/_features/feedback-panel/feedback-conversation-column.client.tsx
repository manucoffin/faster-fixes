"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { MessagesSquare } from "lucide-react";
import { CommentBubble } from "../../_components/comment-bubble";
import { CommentComposer } from "./comment-composer.client";

type FeedbackConversationColumnProps = {
  feedbackId: string;
};

export function FeedbackConversationColumn({
  feedbackId,
}: FeedbackConversationColumnProps) {
  const trpc = useTRPC();
  const commentsQuery = useQuery(
    trpc.authenticated.projects.feedback.listComments.queryOptions({
      feedbackId,
    }),
  );

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2.5">
        <h3 className="text-sm font-semibold">Conversation</h3>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
        {matchQueryStatus(commentsQuery, {
          Loading: (
            <div className="flex flex-col gap-4">
              <Skeleton className="ml-auto h-16 w-3/4" />
              <Skeleton className="ml-auto h-12 w-2/3" />
            </div>
          ),
          Errored: (error) => (
            <Empty>
              <EmptyHeader>
                <EmptyTitle className="text-sm">
                  Failed to load the conversation
                </EmptyTitle>
                <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ),
          Empty: (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <MessagesSquare />
                </EmptyMedia>
                <EmptyTitle className="text-sm">No comments yet</EmptyTitle>
                <EmptyDescription>
                  Notes and replies about this Feedback will appear here.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ),
          Success: ({ data }) => (
            <ol className="flex flex-col gap-4">
              {data.map((comment) => (
                <li key={comment.id}>
                  <CommentBubble comment={comment} />
                </li>
              ))}
            </ol>
          ),
        })}
      </div>

      <CommentComposer key={feedbackId} feedbackId={feedbackId} />
    </>
  );
}
