import { getNarratedRecordingAllowance } from "@/server/auth/subscription";
import { prisma } from "@workspace/db";

/**
 * Whether the Organization may receive one more narrated Recording, with the
 * counters the upload route answers with when it may not, and the Plan's
 * maximum duration the route holds the data part to once it is read.
 */
export async function getNarratedRecordingCapacity(organizationId: string) {
  const { allowed, maxDurationSeconds, count } =
    await getNarratedRecordingAllowance(organizationId, prisma);

  if (allowed) return { allowed: true as const, maxDurationSeconds };

  return {
    allowed: false as const,
    maxDurationSeconds,
    current: count?.used ?? 0,
    limit: count?.limit ?? 0,
  };
}

export type GetNarratedRecordingCapacityOutput = Awaited<
  ReturnType<typeof getNarratedRecordingCapacity>
>;
