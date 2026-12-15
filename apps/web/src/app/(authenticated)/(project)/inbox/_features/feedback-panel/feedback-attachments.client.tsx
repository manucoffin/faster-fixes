"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useQuery } from "@tanstack/react-query";
import { AttachmentList } from "@/app/_domains/feedback/_components/attachment-list.client";

type FeedbackAttachmentsProps = {
  feedbackId: string;
};

// The Attachments the Reviewer or the import sent with the Feedback, read with
// the conversation, whose column already shows a failed read.
export function FeedbackAttachments({ feedbackId }: FeedbackAttachmentsProps) {
  const trpc = useTRPC();
  const conversationQuery = useQuery(
    trpc.authenticated.projects.feedback.getConversation.queryOptions({
      feedbackId,
    }),
  );
  const attachments = conversationQuery.data?.feedback.attachments;

  return attachments ? <AttachmentList attachments={attachments} /> : null;
}
