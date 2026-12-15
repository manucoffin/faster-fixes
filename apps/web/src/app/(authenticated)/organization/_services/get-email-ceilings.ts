import {
  getEmailCeiling,
  resolveOrganizationPlan,
} from "@/server/auth/subscription";
import { ForbiddenError } from "@/server/errors/domain-errors";
import { getInviteEmailCeiling } from "@/server/rate-limit/invite-email-ceiling";
import { isCloud } from "@/utils/environment/env";
import { prisma } from "@workspace/db";
import type { GetEmailCeilingsInput } from "./get-email-ceilings.schema";

type Ceiling = { limit: number; used: number; resetsAt: Date | null };

/**
 * The Organization's two ceilings on emails to Reviewers, with what is used,
 * for its settings. A self-hosted instance has neither, so it answers
 * `isCloud: false` alone.
 */
export async function getEmailCeilings(
  { organizationId, userId }: GetEmailCeilingsInput & { userId: string },
  db: typeof prisma = prisma,
): Promise<
  | { isCloud: true; emailCeiling: Ceiling; inviteEmailCeiling: Ceiling }
  | { isCloud: false }
> {
  const membership = await db.member.findFirst({
    where: { organizationId, userId },
    select: { id: true },
  });

  if (!membership) {
    throw new ForbiddenError("You do not have access to this organization.");
  }

  if (!isCloud()) {
    return { isCloud: false };
  }

  const [{ planName }, emailCeiling] = await Promise.all([
    resolveOrganizationPlan(organizationId, db),
    getEmailCeiling(organizationId, db),
  ]);
  const inviteEmailCeiling = await getInviteEmailCeiling(
    organizationId,
    planName,
    db,
  );

  // Unreachable on the cloud, where both ceilings have a limit.
  if (emailCeiling.limit === null || inviteEmailCeiling.limit === null) {
    return { isCloud: false };
  }

  return {
    isCloud: true,
    emailCeiling: {
      limit: emailCeiling.limit,
      used: emailCeiling.used,
      resetsAt: emailCeiling.resetsAt,
    },
    inviteEmailCeiling: {
      limit: inviteEmailCeiling.limit,
      used: inviteEmailCeiling.used,
      resetsAt: inviteEmailCeiling.resetsAt,
    },
  };
}

export type GetEmailCeilingsOutput = Awaited<
  ReturnType<typeof getEmailCeilings>
>;
