import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { projectReadSelect, toProjectRead } from "./_project-read";

type GetProjectInput = {
  /** The internal id; a public ID never matches. */
  projectId: string;
  /** The Projects the caller may read: the read's whole scope. */
  projectIds: string[];
};

/** One Project among the given ones. */
export async function getProject(
  { projectId, projectIds }: GetProjectInput,
  db: typeof prisma = prisma,
) {
  const project = projectIds.includes(projectId)
    ? await db.project.findUnique({
        where: { id: projectId },
        select: projectReadSelect,
      })
    : null;

  if (!project) throw new NotFoundError("Project not found.");

  return toProjectRead(project);
}

export type GetProjectOutput = Awaited<ReturnType<typeof getProject>>;
