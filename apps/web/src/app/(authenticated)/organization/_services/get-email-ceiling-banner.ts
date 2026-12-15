import { getEmailCeiling } from "@/server/auth/subscription";
import { prisma } from "@workspace/db";
import type { GetEmailCeilingBannerInput } from "./get-email-ceiling-banner.schema";

/**
 * Whether the calling Member sees the banner saying emails to Reviewers have
 * stopped, and until when. Shown to `owner` and `admin` only, once the Email
 * ceiling is reached; it goes when the period resets or the ceiling rises.
 * Any other caller, a non-Member included, gets no banner rather than an error:
 * it decorates every page and gates nothing.
 */
export async function getEmailCeilingBanner(
  { organizationId, userId }: GetEmailCeilingBannerInput & { userId: string },
  db: typeof prisma = prisma,
): Promise<{ show: false } | { show: true; resetsAt: Date }> {
  const manager = await db.member.findFirst({
    where: { organizationId, userId, role: { in: ["owner", "admin"] } },
    select: { id: true },
  });
  if (!manager) return { show: false };

  const ceiling = await getEmailCeiling(organizationId, db);
  // Off the cloud there is no ceiling, hence never a reset date.
  if (ceiling.allowed || !ceiling.resetsAt) return { show: false };

  return { show: true, resetsAt: ceiling.resetsAt };
}

export type GetEmailCeilingBannerOutput = Awaited<
  ReturnType<typeof getEmailCeilingBanner>
>;
