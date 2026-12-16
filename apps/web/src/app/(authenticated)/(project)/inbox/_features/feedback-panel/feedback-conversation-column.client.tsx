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
import { ActivityRun } from "../../_components/activity-run";
import { buildConversationTimeline } from "../../_helpers/conversation-timeline";
import { AwaitingReplyNotice } from "./awaiting-reply-notice.client";
import { CommentComposer } from "./comment-composer.client";
import { CommentItem } from "./comment-item.client";
import { CopyFeedbackLink } from "./copy-feedback-link.client";

type FeedbackConversationColumnProps = {
  feedbackId: string;
};

export function FeedbackConversationColumn({
  feedbackId,
}: FeedbackConversationColumnProps) {
  const trpc = useTRPC();
  const conversationQuery = useQuery(
    trpc.authenticated.projects.feedback.getConversation.queryOptions({
      feedbackId,
    }),
  );

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2.5">
        <h3 className="text-sm font-semibold">Conversation</h3>
        {/* A Video's Feedback has its Share link; an imported one no link. */}
        {(conversationQuery.data?.feedback.origin === "widget" ||
          conversationQuery.data?.feedback.origin === "api") && (
          <CopyFeedbackLink feedbackId={feedbackId} kind="feedback" />
        )}
        {conversationQuery.data?.feedback.origin === "video" && (
          <CopyFeedbackLink feedbackId={feedbackId} kind="share" />
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
        {matchQueryStatus(conversationQuery, {
          Loading: (
            <div className="flex flex-col gap-4">
              <Skeleton className="mx-auto h-4 w-1/2" />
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
              {buildConversationTimeline(data).map((item) =>
                item.kind === "comment" ? (
                  <li key={item.comment.id}>
                    <CommentItem
                      feedbackId={feedbackId}
                      comment={item.comment}
                    />
                  </li>
                ) : (
                  <li key={item.entries[0]?.id}>
                    <ActivityRun entries={item.entries} />
                  </li>
                ),
              )}
            </ol>
          ),
        })}
      </div>

      {conversationQuery.data?.feedback.awaitingReplySince && (
        <AwaitingReplyNotice
          feedbackId={feedbackId}
          reviewerName={conversationQuery.data.feedback.reviewerName}
          since={conversationQuery.data.feedback.awaitingReplySince}
        />
      )}

      {conversationQuery.data && (
        <CommentComposer
          key={feedbackId}
          feedbackId={feedbackId}
          reviewerName={conversationQuery.data.feedback.reviewerName}
          replyEmail={conversationQuery.data.feedback.replyEmail}
        />
      )}
    </>
  );
}
