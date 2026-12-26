import { hasIntegrationInPlan } from "@/app/_domains/integration/_services/has-integration-in-plan";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { inngest } from "@/server/inngest";
import {
  buildEvent,
  feedbackIntegrationIssueRequestedEvent,
} from "@/server/inngest/events";
import { prisma } from "@workspace/db";
import type { CreateGitHubIssueForFeedbackInput } from "./create-github-issue-for-feedback.schema";

export async function createGitHubIssueForFeedback(
  {
    feedbackId,
    userId,
  }: CreateGitHubIssueForFeedbackInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    include: {
      project: {
        select: {
          organizationId: true,
          gitHubLink: { select: { id: true } },
        },
      },
      issueLink: { select: { id: true } },
    },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  // Membership in the Feedback's Organization needs the loaded row, so the
  // denial lives here rather than at the transport edge.
  const membership = await db.member.findFirst({
    where: { organizationId: feedback.project.organizationId, userId },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  if (feedback.issueLink) {
    throw new ConflictError("A GitHub issue already exists for this feedback.");
  }

  if (!feedback.project.gitHubLink) {
    throw new BadRequestError("No GitHub repository linked to this project.");
  }

  // Refused rather than queued: the function that creates the Issue skips a
  // Plan without GitHub.
  const isInPlan = await hasIntegrationInPlan(
    feedback.project.organizationId,
    "github",
    db,
  );

  if (!isInPlan) {
    throw new ForbiddenError(
      "GitHub integration is available on paid plans. Upgrade your plan to create a GitHub issue.",
    );
  }

  await inngest.send(
    buildEvent(feedbackIntegrationIssueRequestedEvent, {
      feedbackId,
      target: "github",
      userId,
    }),
  );

  return { queued: true };
}
