import {
  formatReviewerLink,
  generateReviewerToken,
} from "@/app/_domains/project/_helpers/reviewer-link";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import { randomUUID } from "node:crypto";
import type { RegenerateReviewerTokenInput } from "./regenerate-reviewer-token.schema";

/**
 * "New link": replaces a Widget Reviewer's token and link generation value in
 * one write and returns the new link. The previous token, every link
 * carrying it and every Feedback link of the Reviewer stop working.
 */
export async function regenerateReviewerToken(
  { reviewerId, userId }: RegenerateReviewerTokenInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    include: { project: true },
  });

  // A Reviewer of a Video holds a browser secret, not a token a User hands out.
  if (!reviewer || reviewer.videoId !== null) {
    throw new NotFoundError("Reviewer not found.");
  }

  // Ownership of the Reviewer runs through its Project's Organization, so the
  // denial needs the loaded row and lives here rather than at the transport edge.
  const membership = await db.member.findFirst({
    where: {
      organizationId: reviewer.project.organizationId,
      userId,
      role: { in: ["owner", "admin"] },
    },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  const token = generateReviewerToken();

  await db.reviewer.update({
    where: { id: reviewerId },
    data: {
      token: token.hash,
      tokenEncrypted: token.encrypted,
      linkGeneration: randomUUID(),
    },
  });

  return {
    id: reviewerId,
    shareUrl: formatReviewerLink(reviewer.project.domain, token.raw),
  };
}
