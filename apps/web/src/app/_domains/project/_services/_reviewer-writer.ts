import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import type { prisma } from "@workspace/db";

// Who writes a Reviewer, and the reach each kind of writer has: an `owner` or
// `admin` in their Organization, an API token in the Projects it covers. A
// writer bounded to Projects comes through the API, a Member's MCP connection
// included. The
// actor shapes are spelled here rather than imported from the Feedback domain,
// which already depends on this one.
export type ReviewerWriter =
  | {
      actor: { kind: "user"; userId: string };
      /**
       * The Projects a Member's MCP connection reaches, which bound it to its
       * Organization: outside them a Project is missing.
       */
      projectIds?: string[];
    }
  | {
      actor: { kind: "api"; apiTokenId: string };
      /** The Projects the token covers: outside them a Project is missing. */
      projectIds: string[];
    };

/** Checks the writer may write the Reviewers of the Project and returns it. */
export async function authorizeReviewerWrite(
  db: typeof prisma,
  projectId: string,
  writer: ReviewerWriter,
) {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      organizationId: true,
      domain: true,
      extraOrigins: true,
    },
  });

  if (
    !project ||
    (writer.projectIds && !writer.projectIds.includes(project.id))
  ) {
    throw new NotFoundError("Project not found.");
  }

  if (writer.actor.kind === "user") {
    // Membership in the Project's Organization needs the loaded Project, so
    // the denial lives here rather than at the transport edge.
    const membership = await db.member.findFirst({
      where: {
        organizationId: project.organizationId,
        userId: writer.actor.userId,
        role: { in: ["owner", "admin"] },
      },
    });

    if (!membership) {
      throw new ForbiddenError("Access denied.");
    }
  }

  return project;
}
