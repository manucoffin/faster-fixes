import { buildReviewerLink } from "@/app/_domains/project/_helpers/reviewer-link";
import { areReviewerEmailsStopped } from "@/app/_domains/project/_helpers/stop-link";
import {
  announceEmailCeilingReached,
  getEmailCeiling,
} from "@/server/auth/subscription";
import { recordEmailCeilingUnit } from "@/server/auth/subscription/record-email-ceiling-unit";
import { NotFoundError } from "@/server/errors/domain-errors";
import { inngest } from "@/server/inngest";
import {
  buildEvent,
  reviewerInviteEmailRequestedEvent,
} from "@/server/inngest/events";
import { chargeInviteEmailCeiling } from "@/server/rate-limit/invite-email-ceiling";
import { prisma } from "@workspace/db";

import {
  authorizeReviewerWrite,
  type ReviewerWriter,
} from "./_reviewer-writer";
import type { RequestReviewerInviteInput } from "./request-reviewer-invite.schema";
import {
  InviteEmailCeilingReachedError,
  InviteRecentlySentError,
  ReviewerEmailsStoppedError,
  ReviewerHasNoEmailError,
  ReviewerInactiveError,
} from "../_helpers/reviewer-invite-errors";
import {
  hasNoReviewerLink,
  ReviewerHasNoLinkError,
} from "../_helpers/reviewer-has-no-link-error";
import { ReviewerLinkUnavailableError } from "../_helpers/reviewer-link-unavailable-error";

const RESEND_DELAY_MS = 24 * 60 * 60 * 1000;

export type RequestReviewerInviteDeps = {
  db?: typeof prisma;
  now?: () => Date;
  readEmailCeiling?: (
    organizationId: string,
  ) => Promise<{ allowed: boolean; resetsAt: Date | null }>;
  chargeInviteCeiling?: typeof chargeInviteEmailCeiling;
  recordUnit?: (organizationId: string) => Promise<void>;
  announceCeilingReached?: (organizationId: string) => Promise<void>;
  sendEvent?: (data: {
    reviewerId: string;
    invitedByUserId?: string;
  }) => Promise<unknown>;
};

/**
 * Sends a Widget Reviewer their Reviewer link by email, a first time or
 * again, on an explicit action of an `owner` or `admin` or of an API token.
 * The refusals come in a fixed order, each with its code. When the Email
 * ceiling is reached the request is not refused: nothing is sent, nothing is
 * recorded, and the result says why. Otherwise it records `invitedAt`, counts
 * one unit of both ceilings and hands the email to a background function.
 */
export async function requestReviewerInvite(
  { reviewerId, ...writer }: RequestReviewerInviteInput & ReviewerWriter,
  {
    db = prisma,
    now = () => new Date(),
    readEmailCeiling = (organizationId) => getEmailCeiling(organizationId, db),
    chargeInviteCeiling = chargeInviteEmailCeiling,
    recordUnit = (organizationId) =>
      recordEmailCeilingUnit(organizationId, "invite", db),
    announceCeilingReached = announceEmailCeilingReached,
    sendEvent = (data) =>
      inngest.send(buildEvent(reviewerInviteEmailRequestedEvent, data)),
  }: RequestReviewerInviteDeps = {},
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: {
      projectId: true,
      createdVia: true,
      isActive: true,
      email: true,
      stoppedEmailFingerprints: true,
      tokenEncrypted: true,
      linkGeneration: true,
      invitedAt: true,
      invitedLinkGeneration: true,
    },
  });

  if (!reviewer) throw new NotFoundError("Reviewer not found.");

  const project = await authorizeReviewerWrite(db, reviewer.projectId, writer);

  if (hasNoReviewerLink(reviewer.createdVia)) {
    throw new ReviewerHasNoLinkError();
  }

  if (!reviewer.isActive) throw new ReviewerInactiveError();
  if (!reviewer.email) throw new ReviewerHasNoEmailError();
  if (areReviewerEmailsStopped(reviewer)) {
    throw new ReviewerEmailsStoppedError();
  }
  if (
    !buildReviewerLink({
      domain: project.domain,
      tokenEncrypted: reviewer.tokenEncrypted,
    })
  ) {
    throw new ReviewerLinkUnavailableError();
  }

  const at = now();
  const cutoff = new Date(at.getTime() - RESEND_DELAY_MS);
  if (
    reviewer.invitedAt &&
    reviewer.invitedAt > cutoff &&
    reviewer.invitedLinkGeneration === reviewer.linkGeneration
  ) {
    throw new InviteRecentlySentError(
      new Date(reviewer.invitedAt.getTime() + RESEND_DELAY_MS),
    );
  }

  // Asked before charging the Invite email ceiling: an email that does not
  // leave moves neither ceiling.
  const emailCeiling = await readEmailCeiling(project.organizationId);
  if (!emailCeiling.allowed) {
    await announceCeilingReached(project.organizationId);
    return {
      sent: false,
      reason: "email_ceiling_reached",
      resetsAt: emailCeiling.resetsAt,
    } as const;
  }

  const inviteCeiling = await chargeInviteCeiling(project.organizationId);
  if (inviteCeiling && !inviteCeiling.allowed) {
    throw new InviteEmailCeilingReachedError(new Date(inviteCeiling.resetAt));
  }

  // Conditional on the state read above, so two sends racing for the same
  // link record one request.
  const claim = await db.reviewer.updateMany({
    where: {
      id: reviewerId,
      OR: [
        { invitedAt: null },
        { invitedAt: { lte: cutoff } },
        { invitedLinkGeneration: null },
        { invitedLinkGeneration: { not: reviewer.linkGeneration } },
      ],
    },
    data: { invitedAt: at, invitedLinkGeneration: reviewer.linkGeneration },
  });
  if (claim.count === 0) {
    throw new InviteRecentlySentError(new Date(at.getTime() + RESEND_DELAY_MS));
  }

  try {
    await sendEvent({
      reviewerId,
      invitedByUserId:
        writer.actor.kind === "user" ? writer.actor.userId : undefined,
    });
  } catch (error) {
    // No email left: release the claim so the next send is not refused as
    // recent. The Invite email ceiling keeps the charge, as for any attempt.
    await db.reviewer.updateMany({
      where: {
        id: reviewerId,
        invitedAt: at,
        invitedLinkGeneration: reviewer.linkGeneration,
      },
      data: {
        invitedAt: reviewer.invitedAt,
        invitedLinkGeneration: reviewer.invitedLinkGeneration,
      },
    });
    throw error;
  }
  await recordUnit(project.organizationId);

  return { sent: true, invitedAt: at } as const;
}

export type RequestReviewerInviteOutput = Awaited<
  ReturnType<typeof requestReviewerInvite>
>;
