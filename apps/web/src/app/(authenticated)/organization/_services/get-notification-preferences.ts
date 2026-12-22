import { ForbiddenError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { GetNotificationPreferencesInput } from "./get-notification-preferences.schema";

/**
 * The calling Member's own email preferences in one Organization. Open to
 * every Role: each Member reads only their own.
 */
export async function getNotificationPreferences(
  {
    organizationId,
    userId,
  }: GetNotificationPreferencesInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const membership = await db.member.findFirst({
    where: { organizationId, userId },
    select: { emailOnReviewerReply: true },
  });

  if (!membership) {
    throw new ForbiddenError("You do not have access to this organization.");
  }

  return { emailOnReviewerReply: membership.emailOnReviewerReply };
}

export type GetNotificationPreferencesOutput = Awaited<
  ReturnType<typeof getNotificationPreferences>
>;
