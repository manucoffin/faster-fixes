import {
  type AttachmentChip,
  useAttachmentUploads,
} from "@/app/_domains/feedback/attachment-upload/use-attachment-uploads";
import { useTRPCClient } from "@/lib/trpc/trpc-client";
import type { AppRouter } from "@/server/trpc/routers/_app";
import { TRPCClientError } from "@trpc/client";

/**
 * The files a Member adds to a Comment, uploaded through the dashboard's two
 * procedures as the Member's User. An edit starts from the Comment's own.
 */
export function useComposerAttachments(
  feedbackId: string,
  initialChips?: AttachmentChip[],
) {
  const client = useTRPCClient();
  const feedback = client.authenticated.projects.feedback;

  return useAttachmentUploads(
    {
      reserve: (file) =>
        feedback.createAttachment.mutate({ feedbackId, ...file }),
      complete: (attachmentId) =>
        feedback.completeAttachment.mutate({ attachmentId }),
      // The procedures word their refusals for a Member; anything else, a
      // network failure included, gets the neutral sentence.
      toRefusal: (error) =>
        error instanceof TRPCClientError &&
        (error as TRPCClientError<AppRouter>).data?.code !==
          "INTERNAL_SERVER_ERROR"
          ? error.message
          : null,
    },
    initialChips,
  );
}
