import { getEmailCeiling } from "@/server/auth/subscription";
import { isCloud } from "@/utils/environment/env";
import { prisma } from "@workspace/db";
import type { ListUserEmailCeilingsInput } from "./list-user-email-ceilings.schema";

/**
 * The Email ceiling of each Organization the User belongs to, with its use and
 * the override an instance administrator set, if any. Empty off the cloud,
 * where there is no ceiling to override.
 */
export async function listUserEmailCeilings(
  { userId }: ListUserEmailCeilingsInput,
  db: typeof prisma = prisma,
) {
  if (!isCloud()) return [];

  const members = await db.member.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      organization: {
        select: { id: true, name: true, emailCeilingOverride: true },
      },
    },
  });

  return Promise.all(
    members.map(async ({ organization }) => {
      const ceiling = await getEmailCeiling(organization.id, db);
      return {
        organizationId: organization.id,
        organizationName: organization.name,
        override: organization.emailCeilingOverride,
        limit: ceiling.limit,
        used: ceiling.used,
        resetsAt: ceiling.resetsAt,
      };
    }),
  );
}

export type ListUserEmailCeilingsOutput = Awaited<
  ReturnType<typeof listUserEmailCeilings>
>;
