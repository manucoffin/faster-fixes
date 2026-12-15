import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { ReviewerNotEditableError } from "../_helpers/reviewer-not-editable-error";
import {
  normalizeReviewerEmail,
  requireFreeReviewerEmail,
} from "./_reviewer-email";
import { reviewerReadSelect, toReviewerRead } from "./_reviewer-read";
import {
  authorizeReviewerWrite,
  type ReviewerWriter,
} from "./_reviewer-writer";
import type { UpdateReviewerInput } from "./update-reviewer.schema";

/**
 * Renames a Reviewer, sets, changes or removes their address, and
 * deactivates or restores them, in any combination. The whole patch is
 * checked before the one write, so a refused field leaves every other one as
 * it was. Nothing else moves: no email leaves, the Reviewer link and the
 * Feedback links stay, and no Activity entry is written.
 */
export async function updateReviewer(
  {
    reviewerId,
    name,
    email,
    active,
    ...writer
  }: UpdateReviewerInput & ReviewerWriter,
  db: typeof prisma = prisma,
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: { projectId: true, createdVia: true },
  });

  if (!reviewer) throw new NotFoundError("Reviewer not found.");

  await authorizeReviewerWrite(db, reviewer.projectId, writer);

  // A Video's browser claimed the name, and the next import finds its
  // Reviewer by name: neither holds a person to write to. Both can be
  // deactivated and restored.
  if (reviewer.createdVia === "video" || reviewer.createdVia === "import") {
    const fields = [
      ...(name === undefined ? [] : (["name"] as const)),
      ...(email === undefined ? [] : (["email"] as const)),
    ];
    if (fields.length > 0) throw new ReviewerNotEditableError(fields);
  }

  const address =
    email === undefined ? undefined : normalizeReviewerEmail(email);
  if (address) {
    await requireFreeReviewerEmail(db, {
      projectId: reviewer.projectId,
      email: address,
      reviewerId,
    });
  }

  // An empty patch reads the Reviewer as they are, so `updatedAt` does not move.
  if (name === undefined && address === undefined && active === undefined) {
    const current = await db.reviewer.findUnique({
      where: { id: reviewerId },
      select: reviewerReadSelect,
    });
    if (!current) throw new NotFoundError("Reviewer not found.");
    return toReviewerRead(current);
  }

  const updated = await db.reviewer.update({
    where: { id: reviewerId },
    data: { name, email: address, isActive: active },
    select: reviewerReadSelect,
  });

  return toReviewerRead(updated);
}

export type UpdateReviewerOutput = Awaited<ReturnType<typeof updateReviewer>>;
