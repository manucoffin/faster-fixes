import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { canDeleteLabel } from "../_helpers/feedback-label";
import { readMembership } from "./_comment-writer";
import type { DeleteLabelInput } from "./delete-label.schema";

/**
 * Deletes a Label, for an `owner` or `admin` of its Organization. The database
 * removes it from every Feedback: no Activity entry is written and no
 * Feedback's `updatedAt` moves, since one click could otherwise touch
 * thousands. Entries that cite it keep their copy of its name.
 */
export async function deleteLabel(
  { labelId, userId }: DeleteLabelInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const label = await db.label.findUnique({
    where: { id: labelId },
    select: { organizationId: true },
  });
  if (!label) {
    throw new NotFoundError("Label not found.");
  }
  const { role } = await readMembership(db, label.organizationId, userId);
  if (!canDeleteLabel(role)) {
    throw new ForbiddenError("Only an owner or an admin can delete a label.");
  }

  // A concurrent deletion already removed it: the same answer as a missing one.
  const { count } = await db.label.deleteMany({ where: { id: labelId } });
  if (count === 0) {
    throw new NotFoundError("Label not found.");
  }
  return { id: labelId };
}
