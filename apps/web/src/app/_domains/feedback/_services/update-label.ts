import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { toLabelNameKey } from "../_helpers/feedback-label";
import { LabelNameTakenError } from "../_helpers/label-refusal";
import { readMembership } from "./_comment-writer";
import { findLabelTakingName } from "./_label-name";
import type { UpdateLabelInput } from "./update-label.schema";

/**
 * Renames or recolours a Label, for any Member of its Organization. Another
 * case of its own name is allowed; another Label's name, whatever the case,
 * is not. Every Feedback that carries it follows, and none of them changes.
 */
export async function updateLabel(
  { labelId, name, color, userId }: UpdateLabelInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const label = await db.label.findUnique({
    where: { id: labelId },
    select: { organizationId: true },
  });
  if (!label) {
    throw new NotFoundError("Label not found.");
  }
  await readMembership(db, label.organizationId, userId);

  if (name !== undefined) {
    const taken = await findLabelTakingName(
      db,
      label.organizationId,
      name,
      labelId,
    );
    if (taken) throw new LabelNameTakenError(taken);
  }

  try {
    return await db.label.update({
      where: { id: labelId },
      data: {
        ...(name !== undefined && {
          name,
          normalizedName: toLabelNameKey(name),
        }),
        ...(color !== undefined && { color }),
      },
      select: { id: true, name: true, color: true },
    });
  } catch (error) {
    const winner =
      name === undefined
        ? null
        : await findLabelTakingName(db, label.organizationId, name, labelId);
    if (winner) throw new LabelNameTakenError(winner);
    throw error;
  }
}
