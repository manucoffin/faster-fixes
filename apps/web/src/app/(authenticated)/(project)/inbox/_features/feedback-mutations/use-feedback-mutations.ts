import type { ListFeedbackOutput } from "@/app/(authenticated)/(project)/inbox/_services/list-feedback";
import { planRankPlacement } from "@/app/(authenticated)/(project)/inbox/_helpers/feedback-rank-placement";
import type { GetVideoOutput } from "@/app/(authenticated)/(project)/videos/[videoId]/_services/get-video";
import { useOrgMembers } from "@/app/(authenticated)/(project)/inbox/_features/feedback-panel/use-org-members";
import { useActiveProject } from "@/app/_domains/project/active-project/active-project-provider.client";
import type { FeedbackPriority } from "@/app/_domains/feedback";
import type { ListLabelsOutput } from "@/app/_domains/feedback/_services/list-labels";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

type FeedbackItem = ListFeedbackOutput[number];

// Mirrors the database trigger (ADR-0017): a Status change clears the Rank, so
// the card lands on top of its new column before the list refetches.
function withStatus(feedback: ListFeedbackOutput[number], status: string) {
  if (feedback.status === status) return feedback;
  return { ...feedback, status, rank: null };
}

export function useFeedbackMutations() {
  const { activeProject } = useActiveProject();
  if (!activeProject) {
    throw new Error("useFeedbackMutations requires an active Project.");
  }
  const projectId = activeProject.id;
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { members } = useOrgMembers();

  const feedbackQueryKey = trpc.authenticated.projects.feedback.list.queryKey({
    projectId,
  });
  const toHandleCountQueryKey =
    trpc.authenticated.projects.feedback.countToHandle.queryKey({ projectId });
  // Partial input, so every page, search and sort of the archive table matches.
  const archivedQueryKey =
    trpc.authenticated.projects.feedback.listArchived.queryKey({ projectId });
  // The Video page reads the same Feedback through its own query.
  const videoQueryKey = trpc.authenticated.projects.video.get.pathKey();
  // A Status change adds an Activity entry to the open conversation.
  const conversationQueryKey =
    trpc.authenticated.projects.feedback.getConversation.pathKey();
  // The Organization's Labels, with the number of Feedback carrying each.
  const labelListQueryKey =
    trpc.authenticated.organization.label.list.pathKey();

  // The sidebar badge counts New and Awaiting reply Feedback, and a status
  // change can move Feedback into the Archive (or end Awaiting reply), so
  // every status change refreshes both.
  const invalidateAfterStatusChange = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: feedbackQueryKey }),
      queryClient.invalidateQueries({ queryKey: toHandleCountQueryKey }),
      queryClient.invalidateQueries({ queryKey: archivedQueryKey }),
      queryClient.invalidateQueries({ queryKey: videoQueryKey }),
      queryClient.invalidateQueries({ queryKey: conversationQueryKey }),
    ]);

  const updateStatus = useMutation(
    trpc.authenticated.projects.feedback.updateStatus.mutationOptions({
      onMutate: async ({ feedbackId, status }) => {
        await queryClient.cancelQueries({ queryKey: feedbackQueryKey });
        const previous = queryClient.getQueryData(feedbackQueryKey);

        queryClient.setQueryData(
          feedbackQueryKey,
          (old: ListFeedbackOutput | undefined) =>
            old?.map((f) => (f.id === feedbackId ? withStatus(f, status) : f)),
        );

        return { previous };
      },
      onError: (_err, _vars, context) => {
        if (context?.previous) {
          queryClient.setQueryData(feedbackQueryKey, context.previous);
        }
        toast.error("Failed to update status.");
      },
      onSettled: invalidateAfterStatusChange,
    }),
  );

  const bulkUpdateStatus = useMutation(
    trpc.authenticated.projects.feedback.updateManyStatus.mutationOptions({
      onMutate: async ({ feedbackIds, status }) => {
        await queryClient.cancelQueries({ queryKey: feedbackQueryKey });
        const previous = queryClient.getQueryData(feedbackQueryKey);
        const idSet = new Set(feedbackIds);

        queryClient.setQueryData(
          feedbackQueryKey,
          (old: ListFeedbackOutput | undefined) =>
            old?.map((f) => (idSet.has(f.id) ? withStatus(f, status) : f)),
        );

        return { previous };
      },
      onError: (_err, _vars, context) => {
        if (context?.previous) {
          queryClient.setQueryData(feedbackQueryKey, context.previous);
        }
        toast.error("Failed to update status.");
      },
      onSettled: invalidateAfterStatusChange,
    }),
  );

  const move = useMutation(
    trpc.authenticated.projects.feedback.move.mutationOptions({
      onMutate: async ({ feedbackId, status, beforeId, afterId }) => {
        await queryClient.cancelQueries({ queryKey: feedbackQueryKey });
        const previous =
          queryClient.getQueryData<ListFeedbackOutput>(feedbackQueryKey);

        // The server recomputes the keys from fresh data. These only place the
        // card until the list refetches.
        if (previous) {
          const writes = planRankPlacement({
            column: previous.filter((f) => f.status === status),
            movedId: feedbackId,
            beforeId,
            afterId,
          });
          const keys = new Map(writes.map((w) => [w.feedbackId, w.key]));
          queryClient.setQueryData(
            feedbackQueryKey,
            previous.map((f) => {
              const key = keys.get(f.id);
              const moved = f.id === feedbackId ? { ...f, status } : f;
              return key === undefined ? moved : { ...moved, rank: key };
            }),
          );
        }

        return { previous };
      },
      onError: (_err, _vars, context) => {
        if (context?.previous) {
          queryClient.setQueryData(feedbackQueryKey, context.previous);
        }
        toast.error("Failed to move feedback.");
      },
      // A move to another column is a Status change, so the New count may move.
      onSettled: invalidateAfterStatusChange,
    }),
  );

  // The Labels shown at once come from those the Feedback carries and the
  // Organization's list the picker read, by name like the server's answer.
  const readCachedLabels = (
    labelIds: string[],
    current: FeedbackItem["labels"],
  ) => {
    const known = new Map(
      [
        ...current,
        ...queryClient
          .getQueriesData<ListLabelsOutput>({ queryKey: labelListQueryKey })
          .flatMap(([, data]) => data ?? []),
      ].map((label) => [label.id, label]),
    );
    return [...new Set(labelIds)]
      .flatMap((id) => {
        const label = known.get(id);
        return label ? [{ id, name: label.name, color: label.color }] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  };

  // A triage field shows at once on the board and the Video page; the
  // Activity entry the change writes appears in the open conversation once it
  // lands.
  const updateTriage = useMutation(
    trpc.authenticated.projects.feedback.updateTriage.mutationOptions({
      onMutate: async ({
        feedbackId,
        assigneeId,
        priority,
        dueDate,
        labelIds,
      }) => {
        const assignee =
          assigneeId === undefined
            ? undefined
            : (members.find((member) => member.id === assigneeId) ?? null);
        const withTriage = (feedback: FeedbackItem) =>
          feedback.id !== feedbackId
            ? feedback
            : {
                ...feedback,
                ...(assignee !== undefined && {
                  assignee: assignee && {
                    id: assignee.id,
                    name: assignee.name ?? "",
                    image: assignee.image,
                  },
                }),
                ...(priority !== undefined && { priority }),
                ...(dueDate !== undefined && { dueDate }),
                ...(labelIds !== undefined && {
                  labels: readCachedLabels(labelIds, feedback.labels),
                }),
              };

        await Promise.all([
          queryClient.cancelQueries({ queryKey: feedbackQueryKey }),
          queryClient.cancelQueries({ queryKey: videoQueryKey }),
        ]);
        const previous = queryClient.getQueryData(feedbackQueryKey);
        const previousVideos = queryClient.getQueriesData<GetVideoOutput>({
          queryKey: videoQueryKey,
        });

        queryClient.setQueryData(
          feedbackQueryKey,
          (old: ListFeedbackOutput | undefined) => old?.map(withTriage),
        );
        queryClient.setQueriesData<GetVideoOutput>(
          { queryKey: videoQueryKey },
          (old) => old && { ...old, feedback: old.feedback.map(withTriage) },
        );

        return { previous, previousVideos };
      },
      onError: (_err, _vars, context) => {
        if (context?.previous) {
          queryClient.setQueryData(feedbackQueryKey, context.previous);
        }
        context?.previousVideos.forEach(([queryKey, data]) =>
          queryClient.setQueryData(queryKey, data),
        );
        toast.error("Failed to update the Feedback.");
      },
      onSettled: () =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: feedbackQueryKey }),
          queryClient.invalidateQueries({ queryKey: videoQueryKey }),
          queryClient.invalidateQueries({ queryKey: conversationQueryKey }),
          queryClient.invalidateQueries({ queryKey: labelListQueryKey }),
        ]),
    }),
  );

  return {
    updateStatus: (feedbackId: string, status: string) =>
      updateStatus.mutate({
        feedbackId,
        status: status as "new" | "in_progress" | "resolved" | "archived",
      }),
    bulkUpdateStatus: (feedbackIds: string[], status: string) =>
      bulkUpdateStatus.mutate({
        projectId,
        feedbackIds,
        status: status as "new" | "in_progress" | "resolved" | "archived",
      }),
    moveFeedback: (
      feedbackId: string,
      status: string,
      beforeId: string | null,
      afterId: string | null,
    ) =>
      move.mutate({
        projectId,
        feedbackId,
        status: status as "new" | "in_progress" | "resolved",
        beforeId,
        afterId,
      }),
    updateAssignee: (feedbackId: string, assigneeId: string | null) =>
      updateTriage.mutate({ feedbackId, assigneeId }),
    updatePriority: (feedbackId: string, priority: FeedbackPriority | null) =>
      updateTriage.mutate({ feedbackId, priority }),
    /** `dueDate` is a calendar day as `YYYY-MM-DD`, never an instant. */
    updateDueDate: (feedbackId: string, dueDate: string | null) =>
      updateTriage.mutate({ feedbackId, dueDate }),
    /** The whole list of the Feedback's Labels: it replaces the former one. */
    updateLabels: (feedbackId: string, labelIds: string[]) =>
      updateTriage.mutate({ feedbackId, labelIds }),
  };
}
