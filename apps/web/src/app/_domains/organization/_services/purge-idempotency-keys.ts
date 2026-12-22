import { prisma as defaultPrisma } from "@workspace/db";

type IdempotencyKeyClient = {
  apiIdempotencyKey: {
    deleteMany: (args: {
      where: { expiresAt: { lte: Date } };
    }) => Promise<{ count: number }>;
  };
};

/**
 * Deletes the `Idempotency-Key` records an API token left on v2 once their 24
 * hours are over. An expired record already no longer holds its key; this
 * only reclaims the rows.
 */
export async function purgeIdempotencyKeys({
  prisma = defaultPrisma,
  now = () => new Date(),
}: Partial<{ prisma: IdempotencyKeyClient; now: () => Date }> = {}) {
  const { count } = await prisma.apiIdempotencyKey.deleteMany({
    where: { expiresAt: { lte: now() } },
  });
  return { deletedIdempotencyKeys: count };
}
