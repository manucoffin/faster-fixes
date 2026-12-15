import {
  formatReviewerLink,
  generateReviewerToken,
} from "@/app/_domains/project/_helpers/reviewer-link";
import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import { randomUUID } from "node:crypto";

import { requestInviteWithAction } from "@/app/_domains/project/_services/_invite-with-action";
import {
  authorizeReviewerWrite,
  type ReviewerWriter,
} from "@/app/_domains/project/_services/_reviewer-writer";
import type { RegenerateReviewerTokenInput } from "./regenerate-reviewer-token.schema";
import type { RequestReviewerInviteDeps } from "@/app/_domains/project/_services/request-reviewer-invite";

/**
 * "New link": replaces a Widget Reviewer's token and link generation value in
 * one write and returns the new link. The previous token, every link
 * carrying it and every Feedback link of the Reviewer stop working. It sends
 * nothing by itself: only `sendInvite` sends the new link by Invite email,
 * after the link is replaced and whatever happens to the email.
 */
export async function regenerateReviewerToken(
  {
    reviewerId,
    sendInvite = false,
    ...writer
  }: RegenerateReviewerTokenInput & ReviewerWriter,
  db: typeof prisma = prisma,
  inviteDeps: Omit<RequestReviewerInviteDeps, "db"> = {},
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: { projectId: true, videoId: true },
  });

  // A Reviewer of a Video holds a browser secret, not a token a User hands out.
  if (!reviewer || reviewer.videoId !== null) {
    throw new NotFoundError("Reviewer not found.");
  }

  const project = await authorizeReviewerWrite(db, reviewer.projectId, writer);

  const token = generateReviewerToken();

  await db.reviewer.update({
    where: { id: reviewerId },
    data: {
      token: token.hash,
      tokenEncrypted: token.encrypted,
      linkGeneration: randomUUID(),
    },
  });

  const invite = sendInvite
    ? await requestInviteWithAction(reviewerId, writer, { ...inviteDeps, db })
    : null;

  return {
    id: reviewerId,
    shareUrl: formatReviewerLink(project.domain, token.raw),
    invite,
  };
}
