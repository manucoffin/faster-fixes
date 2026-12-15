import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { DELETED_USER_NAME } from "../_helpers/comment-permissions";

/**
 * Replaces the kept copy of a User's name with "Deleted user" on their
 * Comments and on the Activity entries that name them, as their Actor or as
 * the author of a deleted Comment. Called before the User is deleted, which
 * clears the links these copies stand in for.
 */
export async function updateDeletedUserNameCopies(
  { userId }: { userId: string },
  db: Prisma.TransactionClient = prisma,
) {
  await db.comment.updateMany({
    where: { authorUserId: userId },
    data: { authorName: DELETED_USER_NAME },
  });

  await db.activityEntry.updateMany({
    where: { actorUserId: userId },
    data: { actorName: DELETED_USER_NAME },
  });

  const citing = await db.activityEntry.findMany({
    where: {
      type: "feedback.comment_deleted",
      data: { path: ["author", "id"], equals: userId },
    },
    select: { id: true, data: true },
  });

  for (const entry of citing) {
    const data = entry.data as { author: object };
    await db.activityEntry.update({
      where: { id: entry.id },
      data: {
        data: { ...data, author: { ...data.author, name: DELETED_USER_NAME } },
      },
    });
  }

  for (const side of ["previousAssignee", "newAssignee"] as const) {
    const citingAssignee = await db.activityEntry.findMany({
      where: {
        type: "feedback.assignee_changed",
        data: { path: [side, "id"], equals: userId },
      },
      select: { id: true, data: true },
    });

    for (const entry of citingAssignee) {
      const data = entry.data as Record<typeof side, object>;
      await db.activityEntry.update({
        where: { id: entry.id },
        data: {
          data: { ...data, [side]: { ...data[side], name: DELETED_USER_NAME } },
        },
      });
    }
  }
}
