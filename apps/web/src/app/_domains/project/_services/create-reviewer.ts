import {
  formatReviewerLink,
  generateReviewerToken,
} from "@/app/_domains/project/_helpers/reviewer-link";
import { prisma } from "@workspace/db";

import {
  normalizeReviewerEmail,
  requireFreeReviewerEmail,
} from "./_reviewer-email";
import { requestInviteWithAction } from "./_invite-with-action";
import {
  authorizeReviewerWrite,
  type ReviewerWriter,
} from "./_reviewer-writer";
import type { CreateReviewerInput } from "./create-reviewer.schema";
import type { RequestReviewerInviteDeps } from "./request-reviewer-invite";

/**
 * Creates a Widget Reviewer, with an email address when one is given, and
 * returns its link. Giving an address sends nothing unless `sendInvite`
 * asks for the Invite email, which then leaves with the creation. The
 * Reviewer is created whatever happens to the email; `invite` says.
 */
export async function createReviewer(
  {
    projectId,
    name,
    email,
    sendInvite = false,
    ...writer
  }: CreateReviewerInput & ReviewerWriter,
  db: typeof prisma = prisma,
  inviteDeps: Omit<RequestReviewerInviteDeps, "db"> = {},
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
      // A writer bounded to Projects comes through the API: a token, or a
      // Member's MCP connection.
      createdVia: writer.projectIds ? "api" : "member",
      email: address,
      token: token.hash,
      tokenEncrypted: token.encrypted,
    },
  });

  const invite =
    sendInvite && address
      ? await requestInviteWithAction(reviewer.id, writer, {
          ...inviteDeps,
          db,
        })
      : null;

  return {
    id: reviewer.id,
    name: reviewer.name,
    email: reviewer.email,
    shareUrl: formatReviewerLink(project.domain, token.raw),
    invite,
  };
}
