import { NotFoundError } from "@/server/errors/domain-errors";
import { inngest } from "@/server/inngest";
import { buildEvent, feedbackUpdatedEvent } from "@/server/inngest/events";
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
import { LABELS_PER_FEEDBACK } from "../_helpers/feedback-label";
import {
  AssigneeNotFoundError,
  LabelNotFoundError,
  TooManyLabelsError,
} from "../_helpers/triage-refusal";
import type {
  ActivityCitedLabel,
  ActivityCitedUser,
} from "../_types/activity-entry";
import { dismissAwaitingReplyState } from "./_awaiting-reply";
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
  labels: { select: { label: { select: { id: true, name: true } } } },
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

/** Cited by name, so an entry lists its Labels in a stable order. */
function byName(a: ActivityCitedLabel, b: ActivityCitedLabel) {
  return a.name.localeCompare(b.name);
}

/**
 * The Labels the list given asks for, read as a set, each checked against
 * the Organization: an unknown id is designated by its place in the list.
 */
async function readRequestedLabels(
  db: typeof prisma,
  organizationId: string,
  labelIds: string[],
): Promise<ActivityCitedLabel[]> {
  const distinctIds = [...new Set(labelIds)];
  if (distinctIds.length > LABELS_PER_FEEDBACK) {
    throw new TooManyLabelsError();
  }
  if (distinctIds.length === 0) return [];
  // An id from another Organization reads as unknown, not as a denial.
  const labels = await db.label.findMany({
    where: { id: { in: distinctIds }, organizationId },
    select: { id: true, name: true },
  });
  const found = new Set(labels.map((label) => label.id));
  const unknownIndex = labelIds.findIndex((id) => !found.has(id));
  if (unknownIndex !== -1) throw new LabelNotFoundError(unknownIndex);
  return labels;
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

type FeedbackUpdate = Parameters<
  typeof buildEvent<typeof feedbackUpdatedEvent>
>[1];

type FeedbackChanges = FeedbackUpdate["changes"];

function toChangedBy(
  writer: CommentWriter,
  name: string,
): FeedbackUpdate["changedBy"] {
  return writer.actor.kind === "user"
    ? { kind: "user", userId: writer.actor.userId, name }
    : { kind: "api", apiTokenId: writer.actor.apiTokenId, name };
}

/**
 * Sets the triage fields of a Feedback (assignee, Priority, due date, Labels)
 * and "No reply needed": whichever of them the input carries, for a Member of
 * its Organization or an API token covering its Project. Every field is
 * checked before anything is written, then the Feedback and one Activity
 * entry per changed field are written in one transaction. A field given the
 * value it already has writes nothing; "No reply needed" on a Feedback that is
 * not Awaiting reply changes nothing. A write that changed something is
 * announced once, with every change, for `feedback.updated`. Nothing here
 * touches the Status, the Rank or a Tracker.
 */
export async function updateFeedbackTriage(
  {
    feedbackId,
    assigneeId,
    priority,
    dueDate,
    labelIds,
    awaitingReply,
    ...writer
  }: UpdateFeedbackTriageInput & CommentWriter,
  db: typeof prisma = prisma,
  announceUpdate: (data: FeedbackUpdate) => Promise<unknown> = (data) =>
    inngest.send(buildEvent(feedbackUpdatedEvent, data)),
) {
  const { feedback, name } = await findTriagedFeedback(db, feedbackId, writer);
  const changes: FeedbackChanges = {};

  const data: {
    assigneeId?: string | null;
    priority?: number | null;
    dueDate?: Date | null;
    labels?: {
      deleteMany: { labelId: { in: string[] } };
      create: { labelId: string }[];
    };
    updatedAt?: Date;
  } = {};
  const entries: ReturnType<
    typeof toActivityEntryRow<
      | "feedback.assignee_changed"
      | "feedback.priority_changed"
      | "feedback.due_date_changed"
      | "feedback.labels_changed"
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
    changes.assignee = { from: feedback.assigneeId, to: assigneeId };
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
    changes.priority = { from: previousPriority, to: priority };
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
    changes.dueDate = { from: previousDueDate, to: dueDate };
    entries.push(
      toActivityEntryRow(
        "feedback.due_date_changed",
        { previousDueDate, newDueDate: dueDate },
        writer.actor,
        name,
      ),
    );
  }

  if (labelIds !== undefined) {
    const requested = await readRequestedLabels(
      db,
      feedback.project.organizationId,
      labelIds,
    );
    const previous = feedback.labels.map(({ label }) => label);
    const requestedIds = new Set(requested.map((label) => label.id));
    const previousIds = new Set(previous.map((label) => label.id));
    const added = requested.filter((label) => !previousIds.has(label.id));
    const removed = previous.filter((label) => !requestedIds.has(label.id));
    if (added.length > 0 || removed.length > 0) {
      data.labels = {
        deleteMany: { labelId: { in: removed.map((label) => label.id) } },
        create: added.map((label) => ({ labelId: label.id })),
      };
      // Only join rows change, which would leave `updatedAt` where it was.
      data.updatedAt = new Date();
      const toIds = (labels: ActivityCitedLabel[]) =>
        [...labels].sort(byName).map((label) => label.id);
      changes.labels = {
        added: toIds(added),
        removed: toIds(removed),
        labelIds: toIds(requested),
      };
      entries.push(
        toActivityEntryRow(
          "feedback.labels_changed",
          {
            added: [...added].sort(byName),
            removed: [...removed].sort(byName),
          },
          writer.actor,
          name,
        ),
      );
    }
  }

  // Nothing changed: no entry, and `updatedAt` stays where it was.
  if (entries.length === 0 && awaitingReply === undefined) {
    return { id: feedbackId };
  }

  await db.$transaction(async (tx) => {
    if (entries.length > 0) {
      await tx.feedback.update({ where: { id: feedbackId }, data });
      for (const entry of entries) {
        await tx.activityEntry.create({ data: { feedbackId, ...entry } });
      }
    }
    if (awaitingReply === false) {
      const ended = await dismissAwaitingReplyState(tx, {
        feedbackId,
        at: new Date(),
      });
      if (ended) {
        changes.awaitingReply = { from: true, to: false };
        await tx.activityEntry.create({
          data: {
            feedbackId,
            ...toActivityEntryRow(
              "feedback.reply_not_needed",
              {},
              writer.actor,
              name,
            ),
          },
        });
      }
    }
  });

  if (Object.keys(changes).length > 0) {
    // The write is done: a lost announcement never fails it.
    await announceUpdate({
      feedbackId,
      changedBy: toChangedBy(writer, name),
      changes,
    }).catch(() => {});
  }

  return { id: feedbackId };
}
