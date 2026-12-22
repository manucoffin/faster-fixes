import { createProject } from "@/app/_domains/project/_services/create-project";
import { ForbiddenError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

export async function createOnboardingProject(
  { userId, name, domain }: { userId: string; name: string; domain: string },
  db: typeof prisma = prisma,
) {
  const membership = await db.member.findFirst({
    where: { userId, role: "owner" },
    select: { organizationId: true },
  });

  // The denial needs the loaded membership, so it belongs here rather than at
  // the transport edge.
  if (!membership) {
    throw new ForbiddenError("No organization found.");
  }

  // A refresh after the first attempt finds the Project already created.
  const existingProject = await db.project.findFirst({
    where: { organizationId: membership.organizationId },
    select: { id: true, name: true, publicId: true },
  });
  if (existingProject) return existingProject;

  const project = await createProject(
    {
      organizationId: membership.organizationId,
      actor: { kind: "user", userId },
      name,
      domain,
    },
    db,
  );

  return { id: project.id, name: project.name, publicId: project.publicId };
}
