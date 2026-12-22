import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { normalizeDomain } from "../_helpers/normalize-domain";
import { resolveProjectOrigins } from "../_helpers/open-origins";
import { enforceOpenOriginsPlan } from "./_open-origins-plan";
import { authorizeProjectEditor, type ProjectEditor } from "./_project-editor";
import { projectReadSelect, toProjectRead } from "./_project-read";

type UpdateProjectChanges = {
  projectId: string;
  name?: string;
  /** Already normalised by the domain schema. */
  domain?: string;
  /** As written: normalised and checked here, against the resulting domain. */
  extraOrigins?: string[];
  /** As written: normalised and checked here, against the resulting Allowed origins. */
  openOrigins?: string[];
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
 * When `domain`, `extraOrigins` or `openOrigins` is given, the state they
 * result in is checked before anything is written: a new domain that covers a
 * stored Extra origin, or leaves a stored Open origin outside the Allowed
 * origins, is refused on that entry, unless the corrected list comes with it.
 * The stored Open origins are not checked when the domain stays the same, sent
 * or not: removing an Extra origin closes what it covered and keeps the list.
 * Open origins are then held to the Plan's ceiling per Project, which refuses
 * a list only when it adds an entry.
 */
export async function updateProject(
  {
    projectId,
    name,
    domain,
    extraOrigins,
    openOrigins,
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

  const origins =
    domain === undefined &&
    extraOrigins === undefined &&
    openOrigins === undefined
      ? undefined
      : await checkOrigins(db, projectId, {
          domain,
          extraOrigins,
          openOrigins,
        });

  const data = {
    name,
    domain,
    extraOrigins: origins?.extraOrigins,
    openOrigins: origins?.openOrigins,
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
 * The Extra origins and Open origins to write once the patch applies, each
 * `undefined` when the patch leaves the stored list as it is. The stored
 * domain and lists fill in what the patch leaves out, so a refusal on a stored
 * list keeps its stored index. The Plan is checked after validation.
 */
async function checkOrigins(
  db: typeof prisma,
  projectId: string,
  patch: Pick<UpdateProjectChanges, "domain" | "extraOrigins" | "openOrigins">,
) {
  const stored = await db.project.findUnique({
    where: { id: projectId },
    select: {
      organizationId: true,
      domain: true,
      extraOrigins: true,
      openOrigins: true,
    },
  });
  if (!stored) throw new NotFoundError("Project not found.");

  // A form sends the stored domain back with every save: that is no domain change.
  const changesDomain =
    patch.domain !== undefined &&
    patch.domain !== (normalizeDomain(stored.domain) ?? stored.domain);
  const checksOpenOrigins = changesDomain || patch.openOrigins !== undefined;
  const resolved = resolveProjectOrigins({
    domain: patch.domain ?? stored.domain,
    extraOrigins: patch.extraOrigins ?? stored.extraOrigins,
    openOrigins: checksOpenOrigins
      ? (patch.openOrigins ?? stored.openOrigins)
      : undefined,
  });
  if (resolved.openOrigins && patch.openOrigins !== undefined) {
    await enforceOpenOriginsPlan(
      db,
      stored.organizationId,
      stored.openOrigins,
      resolved.openOrigins,
    );
  }
  return {
    extraOrigins:
      patch.extraOrigins === undefined ? undefined : resolved.extraOrigins,
    openOrigins:
      patch.openOrigins === undefined ? undefined : resolved.openOrigins,
  };
}

export type UpdateProjectOutput = Awaited<ReturnType<typeof updateProject>>;
