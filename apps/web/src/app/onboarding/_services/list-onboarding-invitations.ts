import { prisma } from "@workspace/db";

export async function listOnboardingInvitations(
  { email, now = new Date() }: { email: string; now?: Date },
  db: typeof prisma = prisma,
) {
  return db.invitation.findMany({
    where: {
      email: { equals: email, mode: "insensitive" },
      status: "pending",
      expiresAt: { gt: now },
    },
    select: {
      id: true,
      organizationId: true,
      role: true,
      organization: { select: { name: true } },
      user: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export type ListOnboardingInvitationsOutput = Awaited<
  ReturnType<typeof listOnboardingInvitations>
>;
