import { prisma } from "@workspace/db";

export async function listOnboardingInvitations(
  { email, now = new Date() }: { email: string; now?: Date },
  db: typeof prisma = prisma,
) {
  return db.invitation.findMany({
    where: {
      // Better Auth stores both emails in lowercase. An insensitive match would
      // compile to ILIKE, where the "_" of an address matches any character.
      email: email.toLowerCase(),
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
