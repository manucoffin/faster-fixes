import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { resolveExtraOrigins } from "../_helpers/extra-origins";
import { authorizeProjectEditor, type ProjectEditor } from "./_project-editor";
import { projectReadSelect, toProjectRead } from "./_project-read";

type UpdateProjectChanges = {
  projectId: string;
  name?: string;
  /** Already normalised by the domain schema. */
  domain?: string;
  /** As written: normalised and checked here, against the resulting domain. */
  extraOrigins?: string[];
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
 *
 * When `domain` or `extraOrigins` is given, the state they result in is
 * checked before anything is written: a new domain that covers a stored Extra
 * origin is refused on that entry, unless the corrected list comes with it.
 */
export async function updateProject(
  {
    projectId,
    name,
    domain,
    extraOrigins,
    widgetEnabled,
    sharedReview,
    notifyReviewerOnReply,
    notifyReviewerOnResolved,
    ...editor
  }: UpdateProjectChanges & ProjectEditor,
  db: typeof prisma = prisma,
) {
  await authorizeProjectEditor(
    db,
    projectId,
    editor,
    "Only owners and admins can change the Project settings.",
  );

  const data = {
    name,
    domain,
    extraOrigins:
      domain === undefined && extraOrigins === undefined
        ? undefined
        : await checkExtraOrigins(db, projectId, domain, extraOrigins),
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
      // Set by hand: a nested write alone does not move `@updatedAt`.
      updatedAt: new Date(),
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

/**
 * The Extra origins to write once the patch applies, or `undefined` when it
 * leaves the stored list as it is. The stored domain and list fill in what the
 * patch leaves out, so a refusal on the stored list keeps its stored index.
 */
async function checkExtraOrigins(
  db: Pick<typeof prisma, "project">,
  projectId: string,
  domain: string | undefined,
  extraOrigins: string[] | undefined,
) {
  const stored = await db.project.findUnique({
    where: { id: projectId },
    select: { domain: true, extraOrigins: true },
  });
  if (!stored) throw new NotFoundError("Project not found.");

  const resolved = resolveExtraOrigins(
    domain ?? stored.domain,
    extraOrigins ?? stored.extraOrigins,
  );
  return extraOrigins === undefined ? undefined : resolved;
}

export type UpdateProjectOutput = Awaited<ReturnType<typeof updateProject>>;
