import {
  formatReviewerLink,
  generateReviewerToken,
} from "@/app/_domains/project/_helpers/reviewer-link";
import { prisma } from "@workspace/db";

import {
  normalizeReviewerEmail,
  requireFreeReviewerEmail,
} from "./_reviewer-email";
import {
  authorizeReviewerWrite,
  type ReviewerWriter,
} from "./_reviewer-writer";
import type { CreateReviewerInput } from "./create-reviewer.schema";

/**
 * Creates a Widget Reviewer, with an email address when one is given, and
 * returns its link. Giving an address sends nothing.
 */
export async function createReviewer(
  { projectId, name, email, ...writer }: CreateReviewerInput & ReviewerWriter,
  db: typeof prisma = prisma,
) {
  const project = await authorizeReviewerWrite(db, projectId, writer);

  const address = normalizeReviewerEmail(email);
  if (address) {
    await requireFreeReviewerEmail(db, { projectId, email: address });
  }

  const token = generateReviewerToken();

  const reviewer = await db.reviewer.create({
    data: {
      projectId,
      name,
      email: address,
      token: token.hash,
      tokenEncrypted: token.encrypted,
    },
  });

  return {
    id: reviewer.id,
    name: reviewer.name,
    email: reviewer.email,
    shareUrl: formatReviewerLink(project.domain, token.raw),
  };
}
