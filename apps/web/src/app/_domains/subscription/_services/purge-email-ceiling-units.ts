import { prisma as defaultPrisma } from "@workspace/db";

type EmailCeilingUnitClient = {
  emailCeilingUnit: {
    deleteMany: (args: {
      where: { createdAt: { lt: Date } };
    }) => Promise<{ count: number }>;
  };
};

// The longest Email ceiling period is a calendar month, 31 days; one more day
// keeps every row of a current period whatever the time of the purge.
const RETENTION_MS = 32 * 24 * 60 * 60 * 1000;

/**
 * Deletes the Email ceiling units older than the longest period: no current
 * period can count them any more.
 */
export async function purgeEmailCeilingUnits({
  prisma = defaultPrisma,
  now = () => new Date(),
}: Partial<{ prisma: EmailCeilingUnitClient; now: () => Date }> = {}) {
  const { count } = await prisma.emailCeilingUnit.deleteMany({
    where: { createdAt: { lt: new Date(now().getTime() - RETENTION_MS) } },
  });
  return { deletedEmailCeilingUnits: count };
}
