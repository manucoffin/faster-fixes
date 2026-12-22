import { getAttachmentStorage } from "@/server/auth/subscription";
import { ForbiddenError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { GetAttachmentStorageUsageInput } from "./get-attachment-storage-usage.schema";

/**
 * The Organization's Attachment storage, used and limit in bytes, for its
 * settings. A self-hosted instance has no limit, so it answers `null`.
 */
export async function getAttachmentStorageUsage(
  {
    organizationId,
    userId,
  }: GetAttachmentStorageUsageInput & { userId: string },
  db: typeof prisma = prisma,
): Promise<{ limit: number; used: number } | null> {
  const membership = await db.member.findFirst({
    where: { organizationId, userId },
    select: { id: true },
  });
  if (!membership) {
    throw new ForbiddenError("You do not have access to this organization.");
  }

  const { limit, used } = await getAttachmentStorage(organizationId, db);
  return limit === null ? null : { limit, used };
}

export type GetAttachmentStorageUsageOutput = Awaited<
  ReturnType<typeof getAttachmentStorageUsage>
>;
