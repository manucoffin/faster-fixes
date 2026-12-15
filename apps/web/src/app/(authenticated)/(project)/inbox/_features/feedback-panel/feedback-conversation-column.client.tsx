"use client";

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { MessagesSquare } from "lucide-react";

export function FeedbackConversationColumn() {
  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2.5">
        <h3 className="text-sm font-semibold">Conversation</h3>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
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
      </div>
    </>
  );
}
