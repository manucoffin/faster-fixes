// PROTOTYPE, throwaway: binds one real Feedback to the in-memory store.

import type { ReactNode } from "react";
import type { ListFeedbackOutput } from "../../_services/list-feedback";
import { useOrgMembers } from "../feedback-panel/use-org-members";
import {
  addComment,
  createLabel,
  deleteComment,
  getProtoFeedback,
  updateTriage,
  useProtoState,
  type FeedbackSeed,
  type ProtoActor,
  type ProtoAttachment,
  type ProtoPriority,
  type ProtoVisibility,
} from "./prototype-store";

export type PrototypeFeedbackItem = ListFeedbackOutput[number];

export type PrototypeVariantProps = {
  feedback: PrototypeFeedbackItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // The prototype's own switcher and scenario bar, rendered inside the sheet
  // so the modal does not treat a click on them as a click outside.
  chrome: ReactNode;
};

export const STATUS_LABELS: Record<string, string> = {
  new: "New",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Archived",
};

export const PRIORITY_LABELS: Record<ProtoPriority, string> = {
  urgent: "Urgent",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export function usePrototypeFeedback(feedback: PrototypeFeedbackItem) {
  const state = useProtoState();
  const { members, currentMemberId } = useOrgMembers();

  const seed: FeedbackSeed = {
    id: feedback.id,
    status: feedback.status,
    assigneeId: feedback.assignee?.id ?? null,
    reviewerName: feedback.reviewer.name,
  };
  const proto = getProtoFeedback(state, seed);
  const me: ProtoActor = {
    kind: "user",
    name: members.find((m) => m.id === currentMemberId)?.name ?? "You",
  };

  return {
    proto,
    me,
    members,
    labels: state.labels,
    channel: state.channel,
    isSeeded: state.isSeeded,
    reviewerName: feedback.reviewer.name,

    setStatus(status: string) {
      if (status === proto.status) return;
      updateTriage(
        seed,
        { status },
        me,
        `changed Status from ${STATUS_LABELS[proto.status] ?? proto.status} to ${STATUS_LABELS[status] ?? status}`,
      );
    },

    setAssignee(assigneeId: string | null) {
      if (assigneeId === proto.assigneeId) return;
      const name = members.find((m) => m.id === assigneeId)?.name;
      updateTriage(
        seed,
        { assigneeId },
        me,
        name ? `assigned ${name}` : "removed the assignee",
      );
    },

    setPriority(priority: ProtoPriority | null) {
      if (priority === proto.priority) return;
      updateTriage(
        seed,
        { priority },
        me,
        priority
          ? `set Priority to ${PRIORITY_LABELS[priority]}`
          : "removed the Priority",
      );
    },

    setDueDate(dueDate: string | null) {
      if (dueDate === proto.dueDate) return;
      updateTriage(
        seed,
        { dueDate },
        me,
        dueDate ? `set the due date to ${dueDate}` : "removed the due date",
      );
    },

    toggleLabel(labelId: string) {
      const name = state.labels.find((l) => l.id === labelId)?.name ?? "";
      const has = proto.labelIds.includes(labelId);
      updateTriage(
        seed,
        {
          labelIds: has
            ? proto.labelIds.filter((id) => id !== labelId)
            : [...proto.labelIds, labelId],
        },
        me,
        has ? `removed the Label ${name}` : `added the Label ${name}`,
      );
    },

    createAndAddLabel(name: string) {
      const id = createLabel(name);
      updateTriage(
        seed,
        { labelIds: [...proto.labelIds, id] },
        me,
        `added the Label ${name}`,
      );
    },

    postComment(
      visibility: ProtoVisibility,
      body: string,
      attachments: ProtoAttachment[],
    ) {
      addComment(seed, { visibility, author: me, body, attachments });
    },

    removeComment(commentId: string) {
      deleteComment(seed, commentId, me);
    },
  };
}

export type PrototypeFeedback = ReturnType<typeof usePrototypeFeedback>;
