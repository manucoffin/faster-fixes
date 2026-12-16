import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { toActivityEntryRow } from "../_helpers/activity-actor";
import {
  readStoredDueDate,
  toStoredDueDate,
} from "../_helpers/feedback-due-date";
import {
  readStoredPriority,
  toStoredPriority,
} from "../_helpers/feedback-priority";
import { AssigneeNotFoundError } from "../_helpers/triage-refusal";
import type { ActivityCitedUser } from "../_types/activity-entry";
import {
  type CommentWriter,
  readMembership,
  readTokenName,
} from "./_comment-writer";
import type { UpdateFeedbackTriageInput } from "./update-feedback-triage.schema";

const assigneeSelect = {
  userId: true,
  user: { select: { name: true, email: true } },
} as const;

const triageSelect = {
  assigneeId: true,
  assignee: { select: assigneeSelect },
  priority: true,
  dueDate: true,
  project: { select: { organizationId: true } },
} as const;

// An entry cites the assignee's User, so their name can be rewritten when
// their account is deleted.
function toCitedUser(member: {
  userId: string;
  user: { name: string; email: string };
}): ActivityCitedUser {
  return { id: member.userId, name: member.user.name || member.user.email };
}

/** The Feedback as the writer may reach it: a token, in the Projects it covers. */
async function findTriagedFeedback(
  db: typeof prisma,
  feedbackId: string,
  writer: CommentWriter,
) {
  const feedback =
    "projectIds" in writer
      ? await db.feedback.findFirst({
          where: { id: feedbackId, projectId: { in: writer.projectIds } },
          select: triageSelect,
        })
      : await db.feedback.findUnique({
          where: { id: feedbackId },
          select: triageSelect,
        });
  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }
  const name =
    "projectIds" in writer
      ? await readTokenName(db, writer.actor.apiTokenId)
      : (
          await readMembership(
            db,
            feedback.project.organizationId,
            writer.actor.userId,
          )
        ).name;
  return { feedback, name };
}

/**
 * Sets the triage fields of a Feedback: whichever of them the input carries,
 * for a Member of its Organization or an API token covering its Project.
 * Every field is checked before anything is written, then the Feedback and
 * one Activity entry per changed field are written in one transaction. A
 * field given the value it already has writes nothing. Nothing here touches
 * the Status, the Rank, Awaiting reply or a Tracker.
 */
export async function updateFeedbackTriage(
  {
    feedbackId,
    assigneeId,
    priority,
    dueDate,
    ...writer
  }: UpdateFeedbackTriageInput & CommentWriter,
  db: typeof prisma = prisma,
) {
  const { feedback, name } = await findTriagedFeedback(db, feedbackId, writer);

  const data: {
    assigneeId?: string | null;
    priority?: number | null;
    dueDate?: Date | null;
  } = {};
  const entries: ReturnType<
    typeof toActivityEntryRow<
      | "feedback.assignee_changed"
      | "feedback.priority_changed"
      | "feedback.due_date_changed"
    >
  >[] = [];

  if (assigneeId !== undefined && assigneeId !== feedback.assigneeId) {
    let newAssignee: ActivityCitedUser | null = null;
    if (assigneeId !== null) {
      // An id from another Organization reads as unknown, not as a denial.
      const assignee = await db.member.findFirst({
        where: {
          id: assigneeId,
          organizationId: feedback.project.organizationId,
        },
        select: assigneeSelect,
      });
      if (!assignee) {
        throw new AssigneeNotFoundError();
      }
      newAssignee = toCitedUser(assignee);
    }
    data.assigneeId = assigneeId;
    entries.push(
      toActivityEntryRow(
        "feedback.assignee_changed",
        {
          previousAssignee: feedback.assignee && toCitedUser(feedback.assignee),
          newAssignee,
        },
        writer.actor,
        name,
      ),
    );
  }

  const previousPriority = readStoredPriority(feedback.priority);
  if (priority !== undefined && priority !== previousPriority) {
    data.priority = toStoredPriority(priority);
    entries.push(
      toActivityEntryRow(
        "feedback.priority_changed",
        { previousPriority, newPriority: priority },
        writer.actor,
        name,
      ),
    );
  }

  const previousDueDate = readStoredDueDate(feedback.dueDate);
  if (dueDate !== undefined && dueDate !== previousDueDate) {
    data.dueDate = toStoredDueDate(dueDate);
    entries.push(
      toActivityEntryRow(
        "feedback.due_date_changed",
        { previousDueDate, newDueDate: dueDate },
        writer.actor,
        name,
      ),
    );
  }

  // Nothing changed: no entry, and `updatedAt` stays where it was.
  if (entries.length === 0) return { id: feedbackId };

  await db.$transaction(async (tx) => {
    await tx.feedback.update({ where: { id: feedbackId }, data });
    for (const entry of entries) {
      await tx.activityEntry.create({ data: { feedbackId, ...entry } });
    }
  });

  return { id: feedbackId };
}
