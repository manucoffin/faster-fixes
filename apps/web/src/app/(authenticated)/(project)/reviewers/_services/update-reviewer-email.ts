import { BadRequestError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import {
  normalizeReviewerEmail,
  requireFreeReviewerEmail,
} from "@/app/_domains/project/_services/_reviewer-email";
import {
  authorizeReviewerWrite,
  type ReviewerWriter,
} from "@/app/_domains/project/_services/_reviewer-writer";
import type { UpdateReviewerEmailInput } from "./update-reviewer-email.schema";

/**
 * Sets, changes or removes a Widget Reviewer's email address. Nothing else
 * moves: no email leaves, the Reviewer token and the Feedback links stay, and
 * no Activity entry is written.
 */
export async function updateReviewerEmail(
  {
    reviewerId,
    email,
    ...writer
  }: Omit<UpdateReviewerEmailInput, "email"> & {
    /** Empty or `null` removes the address. */
    email: string | null;
  } & ReviewerWriter,
  db: typeof prisma = prisma,
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: {
      projectId: true,
      videoId: true,
      createdVia: true,
      email: true,
    },
  });

  // A Reviewer of a Video holds a browser secret and no address in this slice.
  if (!reviewer || reviewer.videoId !== null) {
    throw new NotFoundError("Reviewer not found.");
  }

  await authorizeReviewerWrite(db, reviewer.projectId, writer);

  // The import Reviewer has no person behind it, so nobody to write to.
  if (reviewer.createdVia === "import") {
    throw new BadRequestError(
      "The Reviewer of imported feedback cannot have an email address.",
    );
  }

  const address = normalizeReviewerEmail(email);
  if (address === reviewer.email) {
    return { id: reviewerId, email: address };
  }

  if (address) {
    await requireFreeReviewerEmail(db, {
      projectId: reviewer.projectId,
      email: address,
      reviewerId,
    });
  }

  await db.reviewer.update({
    where: { id: reviewerId },
    data: { email: address },
  });

  return { id: reviewerId, email: address };
}
