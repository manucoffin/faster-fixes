import { ForbiddenError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { UpdateNotificationPreferencesInput } from "./update-notification-preferences.schema";

/**
 * Sets the calling Member's own email preferences in one Organization, and in
 * no other. Open to every Role; nobody sets them for someone else.
 */
export async function updateNotificationPreferences(
  {
    organizationId,
    userId,
    emailOnReviewerReply,
  }: UpdateNotificationPreferencesInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const membership = await db.member.findFirst({
    where: { organizationId, userId },
    select: { id: true },
  });

  if (!membership) {
    throw new ForbiddenError("You do not have access to this organization.");
  }

  const member = await db.member.update({
    where: { id: membership.id },
    data: { emailOnReviewerReply },
    select: { emailOnReviewerReply: true },
  });

  return { emailOnReviewerReply: member.emailOnReviewerReply };
}
