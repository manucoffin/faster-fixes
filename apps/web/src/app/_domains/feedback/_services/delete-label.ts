import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { canDeleteLabel } from "../_helpers/feedback-label";
import { findEditableLabel, type LabelEditor } from "./_label-editor";
import type { DeleteLabelInput } from "./delete-label.schema";

/**
 * Deletes a Label, for an `owner` or `admin` of its Organization or a token
 * covering every Project. The database
 * removes it from every Feedback: no Activity entry is written and no
 * Feedback's `updatedAt` moves, since one click could otherwise touch
 * thousands. Entries that cite it keep their copy of its name.
 */
export async function deleteLabel(
  { labelId, ...editor }: DeleteLabelInput & LabelEditor,
  db: typeof prisma = prisma,
) {
  const { role } = await findEditableLabel(db, labelId, editor);
  // A token has no Role: its scope and its coverage are the protection.
  if (role !== null && !canDeleteLabel(role)) {
    throw new ForbiddenError("Only an owner or an admin can delete a label.");
  }

  // A concurrent deletion already removed it: the same answer as a missing one.
  const { count } = await db.label.deleteMany({ where: { id: labelId } });
  if (count === 0) {
    throw new NotFoundError("Label not found.");
  }
  return { id: labelId };
}
