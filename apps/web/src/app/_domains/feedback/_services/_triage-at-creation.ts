import type { prisma } from "@workspace/db";

import { toStoredDueDate } from "../_helpers/feedback-due-date";
import { LABELS_PER_FEEDBACK } from "../_helpers/feedback-label";
import {
  type FeedbackPriority,
  toStoredPriority,
} from "../_helpers/feedback-priority";
import {
  AssigneeNotFoundError,
  LabelNotFoundError,
  TooManyLabelsError,
} from "../_helpers/triage-refusal";

/** The triage fields a created or imported Feedback may start with. */
export type FeedbackTriageAtCreation = {
  /** A Member id; `null` or absent, assigned to nobody. */
  assigneeId?: string | null;
  /** Label ids, read as a set. */
  labelIds?: string[];
  priority?: FeedbackPriority | null;
  /** `YYYY-MM-DD`, never an instant. */
  dueDate?: string | null;
};

/** The Members and Labels of the Organization that the values given name. */
type TriageReferences = { memberIds: Set<string>; labelIds: Set<string> };

/**
 * Reads, in one query each, which of the Members and Labels named across
 * every Feedback being created belong to the Organization. An id from another
 * Organization reads as unknown, not as a denial.
 */
export async function readTriageReferences(
  db: Pick<typeof prisma, "member" | "label">,
  organizationId: string,
  values: FeedbackTriageAtCreation[],
): Promise<TriageReferences> {
  const memberIds = [
    ...new Set(values.flatMap(({ assigneeId }) => assigneeId ?? [])),
  ];
  const labelIds = [
    ...new Set(values.flatMap(({ labelIds = [] }) => labelIds)),
  ];
  const [members, labels] = await Promise.all([
    memberIds.length === 0
      ? []
      : db.member.findMany({
          where: { id: { in: memberIds }, organizationId },
          select: { id: true },
        }),
    labelIds.length === 0
      ? []
      : db.label.findMany({
          where: { id: { in: labelIds }, organizationId },
          select: { id: true },
        }),
  ]);
  return {
    memberIds: new Set(members.map(({ id }) => id)),
    labelIds: new Set(labels.map(({ id }) => id)),
  };
}

/**
 * The columns one Feedback is created with for the triage values given,
 * checked against the Organization's Members and Labels: the same rules as a
 * change of the fields, but no Activity entry, since `feedback.created` is
 * enough.
 */
export function toTriageCreateData(
  { assigneeId, labelIds, priority, dueDate }: FeedbackTriageAtCreation,
  references: TriageReferences,
) {
  if (assigneeId && !references.memberIds.has(assigneeId)) {
    throw new AssigneeNotFoundError();
  }
  const distinctLabelIds = [...new Set(labelIds ?? [])];
  if (distinctLabelIds.length > LABELS_PER_FEEDBACK) {
    throw new TooManyLabelsError();
  }
  const unknownIndex = (labelIds ?? []).findIndex(
    (id) => !references.labelIds.has(id),
  );
  if (unknownIndex !== -1) throw new LabelNotFoundError(unknownIndex);

  return {
    assigneeId: assigneeId ?? undefined,
    priority: priority ? toStoredPriority(priority) : undefined,
    dueDate: dueDate ? toStoredDueDate(dueDate) : undefined,
    labels:
      distinctLabelIds.length > 0
        ? { create: distinctLabelIds.map((labelId) => ({ labelId })) }
        : undefined,
  };
}
