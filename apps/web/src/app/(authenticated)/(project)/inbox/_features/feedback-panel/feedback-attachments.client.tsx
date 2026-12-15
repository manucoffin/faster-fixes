"use client";

import { AttachmentList } from "@/app/_domains/feedback/_components/attachment-list.client";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { useQuery } from "@tanstack/react-query";
import { AttachmentActions } from "./attachment-actions.client";

type FeedbackAttachmentsProps = {
  feedbackId: string;
};

// The Attachments the Reviewer or the import sent with the Feedback, read with
// the conversation, whose column already shows a failed read. Nothing is
// added here; an owner or an admin may take one out.
export function FeedbackAttachments({ feedbackId }: FeedbackAttachmentsProps) {
  const trpc = useTRPC();
  const conversationQuery = useQuery(
    trpc.authenticated.projects.feedback.getConversation.queryOptions({
      feedbackId,
    }),
  );
  const feedback = conversationQuery.data?.feedback;
  if (!feedback) return null;

  return (
    <AttachmentList
      attachments={feedback.attachments}
      renderActions={
        feedback.permissions.removeAttachment
          ? (attachment) => (
              <AttachmentActions
                feedbackId={feedbackId}
                attachment={attachment}
                parent={{ kind: "feedback" }}
              />
            )
          : undefined
      }
    />
  );
}
