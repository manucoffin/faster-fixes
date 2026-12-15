import { isCloud } from "@/utils/environment/env";
import type { PrismaClient } from "@workspace/db/types";

/** What a unit of the Email ceiling was spent on. */
export type EmailCeilingUnitKind = "invite" | "reviewer_notification";

/**
 * Counts one email to a Reviewer against the Organization's Email ceiling, at
 * the moment it is handed to the mailer. The row holds the Organization, the
 * time and the kind, never an address. Off the cloud there is no ceiling, so
 * nothing is recorded.
 */
export async function recordEmailCeilingUnit(
  organizationId: string,
  kind: EmailCeilingUnitKind,
  prisma: PrismaClient,
): Promise<void> {
  if (!isCloud()) return;

  await prisma.emailCeilingUnit.create({ data: { organizationId, kind } });
}
