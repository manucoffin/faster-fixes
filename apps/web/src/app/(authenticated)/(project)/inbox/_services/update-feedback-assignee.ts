import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import {
  type ActivityCitedUser,
  type ActorOf,
  toActivityEntryRow,
} from "@/app/_domains/feedback";
import { prisma } from "@workspace/db";
import type { UpdateFeedbackAssigneeInput } from "./update-feedback-assignee.schema";

const assigneeSelect = {
  userId: true,
  user: { select: { name: true, email: true } },
} as const;

// An entry cites the assignee's User, so their name can be rewritten when
// their account is deleted.
function toCitedUser(member: {
  userId: string;
  user: { name: string; email: string };
}): ActivityCitedUser {
  return { id: member.userId, name: member.user.name || member.user.email };
}

/**
 * Assigns a Feedback to a Member of its Organization, or clears its
 * assignee, and records the `feedback.assignee_changed` entry in the same
 * transaction.
 */
export async function updateFeedbackAssignee(
  {
    feedbackId,
    assigneeId,
    actor,
  }: UpdateFeedbackAssigneeInput & { actor: ActorOf<"user"> },
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      assigneeId: true,
      assignee: { select: assigneeSelect },
      project: { select: { organizationId: true } },
    },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  // Membership in the Feedback's Organization needs the loaded row, so the
  // denial lives here rather than at the transport edge.
  const membership = await db.member.findFirst({
    where: {
      organizationId: feedback.project.organizationId,
      userId: actor.userId,
    },
    select: { user: { select: { name: true, email: true } } },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  // Assigning the Member already assigned changes nothing and records nothing.
  if (feedback.assigneeId === assigneeId) return { id: feedbackId };

  let newAssignee: ActivityCitedUser | null = null;
  if (assigneeId) {
    // The assignee must be a Member of the same Organization, so an id from
    // another Organization reads as unknown rather than as a denial.
    const assignee = await db.member.findFirst({
      where: {
        id: assigneeId,
        organizationId: feedback.project.organizationId,
      },
      select: assigneeSelect,
    });

    if (!assignee) {
      throw new NotFoundError("Member not found.");
    }
    newAssignee = toCitedUser(assignee);
  }

  const entry = toActivityEntryRow(
    "feedback.assignee_changed",
    {
      previousAssignee: feedback.assignee && toCitedUser(feedback.assignee),
      newAssignee,
    },
    actor,
    membership.user.name || membership.user.email,
  );

  await db.$transaction(async (tx) => {
    await tx.feedback.update({
      where: { id: feedbackId },
      data: { assigneeId },
    });
    await tx.activityEntry.create({ data: { feedbackId, ...entry } });
  });

  return { id: feedbackId };
}
