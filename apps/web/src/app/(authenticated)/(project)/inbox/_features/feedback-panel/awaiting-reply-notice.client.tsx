"use client";

import { Button } from "@workspace/ui/components/button";
import { formatDistanceToNowStrict } from "date-fns";
import { Reply } from "lucide-react";
import { useDismissAwaitingReply } from "./use-dismiss-awaiting-reply";

type AwaitingReplyNoticeProps = {
  feedbackId: string;
  reviewerName: string;
  since: Date;
};

// Shown above the composer while the Feedback is Awaiting reply.
export function AwaitingReplyNotice({
  feedbackId,
  reviewerName,
  since,
}: AwaitingReplyNoticeProps) {
  const dismiss = useDismissAwaitingReply({ feedbackId });

  return (
    <div className="flex shrink-0 items-center gap-2 border-t bg-violet-500/12 px-4 py-1.5 text-xs text-violet-700 dark:text-violet-300">
      <Reply className="size-3.5 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 truncate">
        {reviewerName} replied{" "}
        {formatDistanceToNowStrict(since, { addSuffix: true })}.
      </p>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 shrink-0 text-violet-700 hover:bg-violet-500/15 hover:text-violet-800 dark:text-violet-300 dark:hover:text-violet-200"
        disabled={dismiss.isPending}
        onClick={() => dismiss.mutate({ feedbackId })}
      >
        No reply needed
      </Button>
    </div>
  );
}
