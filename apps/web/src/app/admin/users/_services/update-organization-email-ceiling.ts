import {
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { isCloud } from "@/utils/environment/env";
import { prisma } from "@workspace/db";
import type { UpdateOrganizationEmailCeilingInput } from "./update-organization-email-ceiling.schema";

/**
 * Sets or clears an Organization's override of its Email ceiling. The number
 * replaces the Plan's level at once, upward or downward, on any Plan, with no
 * end date, and survives a Plan change. Only an instance administrator reaches
 * it, through `adminProcedure`.
 */
export async function updateOrganizationEmailCeiling(
  { organizationId, override }: UpdateOrganizationEmailCeilingInput,
  db: typeof prisma = prisma,
) {
  if (!isCloud()) {
    throw new PreconditionFailedError(
      "This instance has no email ceiling to override.",
    );
  }

  const organization = await db.organization.findUnique({
    where: { id: organizationId },
    select: { id: true },
  });
  if (!organization) throw new NotFoundError("Organization not found.");

  return db.organization.update({
    where: { id: organizationId },
    data: { emailCeilingOverride: override },
    select: { id: true, emailCeilingOverride: true },
  });
}

export type UpdateOrganizationEmailCeilingOutput = Awaited<
  ReturnType<typeof updateOrganizationEmailCeiling>
>;
