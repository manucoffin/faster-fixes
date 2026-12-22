import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import type { prisma } from "@workspace/db";

/**
 * Who changes or deletes a Project: an `owner` or `admin` of its
 * Organization, or an API token among the Projects it covers. A Member's MCP
 * connection is bounded to its Projects too, and still needs the Role.
 */
export type ProjectEditor =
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

/**
 * Refuses an editor who may not act on the Project: a token that does not
 * cover it finds it missing, a User who is not `owner` or `admin` of its
 * Organization is denied with `deniedMessage`.
 */
export async function authorizeProjectEditor(
  db: Pick<typeof prisma, "project" | "member">,
  projectId: string,
  editor: ProjectEditor,
  deniedMessage: string,
) {
  if (editor.projectIds && !editor.projectIds.includes(projectId)) {
    throw new NotFoundError("Project not found.");
  }

  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { organizationId: true },
  });
  if (!project) throw new NotFoundError("Project not found.");

  if (editor.actor.kind === "user") {
    // Membership in the Project's Organization needs the loaded Project, so
    // the denial lives here rather than at the transport edge.
    const membership = await db.member.findFirst({
      where: {
        organizationId: project.organizationId,
        userId: editor.actor.userId,
        role: { in: ["owner", "admin"] },
      },
      select: { id: true },
    });
    if (!membership) throw new ForbiddenError(deniedMessage);
  }
}
