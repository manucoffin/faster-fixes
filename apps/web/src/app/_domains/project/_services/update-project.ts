import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { projectReadSelect, toProjectRead } from "./_project-read";

/**
 * Who changes a Project: an `owner` or `admin` of its Organization, or an API
 * token among the Projects it covers.
 */
export type ProjectEditor =
  | { actor: { kind: "user"; userId: string } }
  | {
      actor: { kind: "api"; apiTokenId: string };
      /** The Projects the token covers: outside them a Project is missing. */
      projectIds: string[];
    };

type UpdateProjectChanges = {
  projectId: string;
  name?: string;
  /** Already normalised by the domain schema. */
  domain?: string;
  widgetEnabled?: boolean;
  sharedReview?: boolean;
  notifyReviewerOnReply?: boolean;
  notifyReviewerOnResolved?: boolean;
};

/**
 * Changes the fields given and leaves every other one as it is, then reads the
 * Project back. A new domain rewrites nothing else: the Reviewer link is built
 * on the current domain each time it is read, so every Reviewer token and
 * Feedback link stays valid. Nothing is sent and no Webhook event is
 * published.
 */
export async function updateProject(
  {
    projectId,
    name,
    domain,
    widgetEnabled,
    sharedReview,
    notifyReviewerOnReply,
    notifyReviewerOnResolved,
    ...editor
  }: UpdateProjectChanges & ProjectEditor,
  db: typeof prisma = prisma,
) {
  await authorizeProjectEdit(db, projectId, editor);

  const data = {
    name,
    domain,
    sharedReview,
    notifyReviewerOnReply,
    notifyReviewerOnResolved,
  };
  const changesNothing =
    widgetEnabled === undefined &&
    Object.values(data).every((value) => value === undefined);

  // An empty patch reads the Project as it is, so `updatedAt` does not move.
  if (changesNothing) {
    const project = await db.project.findUnique({
      where: { id: projectId },
      select: projectReadSelect,
    });
    if (!project) throw new NotFoundError("Project not found.");
    return toProjectRead(project);
  }

  const project = await db.project.update({
    where: { id: projectId },
    data: {
      ...data,
      // A Project may have no stored Widget setting yet, so the switch upserts.
      widgetConfig:
        widgetEnabled === undefined
          ? undefined
          : {
              upsert: {
                create: { enabled: widgetEnabled },
                update: { enabled: widgetEnabled },
              },
            },
    },
    select: projectReadSelect,
  });

  return toProjectRead(project);
}

async function authorizeProjectEdit(
  db: typeof prisma,
  projectId: string,
  editor: ProjectEditor,
) {
  if ("projectIds" in editor && !editor.projectIds.includes(projectId)) {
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
    if (!membership) {
      throw new ForbiddenError(
        "Only owners and admins can change the Project settings.",
      );
    }
  }
}

export type UpdateProjectOutput = Awaited<ReturnType<typeof updateProject>>;
