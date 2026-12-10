import { generateReviewerToken } from "@/app/_domains/project/_helpers/generate-reviewer-token";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { RegenerateReviewerTokenInput } from "./regenerate-reviewer-token.schema";

/**
 * Replaces a Widget Reviewer's token and returns the new link once. The
 * previous token, and every link carrying it, stops working.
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
    data: { token: token.hash },
  });

  return {
    id: reviewerId,
    shareUrl: `https://${reviewer.project.domain}?ff_token=${token.raw}`,
  };
}
