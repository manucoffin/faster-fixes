import {
  rateLimitKey,
  rateLimitWindowMs,
} from "@/server/rate-limit/check-rate-limit";
import { prisma as defaultPrisma } from "@workspace/db";

type RateLimitClient = {
  rateLimit: {
    deleteMany: (args: {
      where: {
        OR: { key: { startsWith: string } }[];
        lastRequest: { lt: bigint };
      };
    }) => Promise<{ count: number }>;
  };
};

const ADDRESS_ACTIONS = ["open:submit:address", "open:create:address"] as const;

/**
 * Deletes the counters per address of the Open origins whose window is over,
 * so a fingerprint outlives its window by an hour at most. Every other
 * counter, the Project's own included, is left alone.
 */
export async function purgeOpenOriginAddressCounters({
  prisma = defaultPrisma,
  now = () => new Date(),
}: Partial<{ prisma: RateLimitClient; now: () => Date }> = {}) {
  // Both address counters share one window.
  const windowStart =
    now().getTime() - rateLimitWindowMs("open:submit:address");
  const { count } = await prisma.rateLimit.deleteMany({
    where: {
      OR: ADDRESS_ACTIONS.map((action) => ({
        key: { startsWith: rateLimitKey("", action) },
      })),
      lastRequest: { lt: BigInt(windowStart) },
    },
  });
  return { deletedAddressCounters: count };
}
