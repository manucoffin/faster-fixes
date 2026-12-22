import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import { randomUUID } from "node:crypto";

import {
  hasNoReviewerLink,
  ReviewerHasNoLinkError,
} from "../_helpers/reviewer-has-no-link-error";
import {
  ReviewerEmailsStoppedError,
  ReviewerHasNoEmailError,
  ReviewerInactiveError,
} from "../_helpers/reviewer-invite-errors";
import {
  formatReviewerLink,
  generateReviewerToken,
} from "../_helpers/reviewer-link";
import { areReviewerEmailsStopped } from "../_helpers/stop-link";
import { requestInviteWithAction } from "./_invite-with-action";
import {
  authorizeReviewerWrite,
  type ReviewerWriter,
} from "./_reviewer-writer";
import type { RegenerateReviewerTokenInput } from "./regenerate-reviewer-token.schema";
import type { RequestReviewerInviteDeps } from "./request-reviewer-invite";

/**
 * "New link": replaces a Reviewer's token and link generation value in one
 * write and returns the new link. The previous token, every link carrying it
 * and every Feedback link of the Reviewer stop working. It sends nothing by
 * itself: `sendInvite` sends the new link by Invite email once it is
 * replaced. An email that could never leave refuses the whole request before
 * anything is replaced; a ceiling that stops it is reported in `invite`.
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
    select: {
      projectId: true,
      createdVia: true,
      isActive: true,
      email: true,
      stoppedEmailFingerprints: true,
    },
  });

  if (!reviewer) throw new NotFoundError("Reviewer not found.");

  const project = await authorizeReviewerWrite(db, reviewer.projectId, writer);

  if (hasNoReviewerLink(reviewer.createdVia)) {
    throw new ReviewerHasNoLinkError();
  }

  if (sendInvite) {
    if (!reviewer.isActive) throw new ReviewerInactiveError();
    if (!reviewer.email) throw new ReviewerHasNoEmailError();
    if (areReviewerEmailsStopped(reviewer)) {
      throw new ReviewerEmailsStoppedError();
    }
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

  const invite = sendInvite
    ? await requestInviteWithAction(reviewerId, writer, { ...inviteDeps, db })
    : null;

  return {
    id: reviewerId,
    shareUrl: formatReviewerLink(project.domain, token.raw),
    invite,
  };
}

export type RegenerateReviewerTokenOutput = Awaited<
  ReturnType<typeof regenerateReviewerToken>
>;
