import { isCloud } from "@/utils/environment/env";
import type { PrismaClient } from "@workspace/db/types";
import { announceEmailCeilingReached } from "./announce-email-ceiling-reached";
import { getEmailCeiling } from "./get-email-ceiling";

/** What a unit of the Email ceiling was spent on. */
export type EmailCeilingUnitKind = "invite" | "reviewer_notification";

/**
 * Counts one email to a Reviewer against the Organization's Email ceiling, at
 * the moment it is handed to the mailer. The row holds the Organization, the
 * time and the kind, never an address. The unit that reaches the ceiling
 * announces it, so the `owner` and `admin` Members learn it without waiting for
 * an email to be dropped. Off the cloud there is no ceiling, so nothing is
 * recorded.
 */
export async function recordEmailCeilingUnit(
  organizationId: string,
  kind: EmailCeilingUnitKind,
  prisma: PrismaClient,
  announceReached: (
    organizationId: string,
  ) => Promise<void> = announceEmailCeilingReached,
): Promise<void> {
  if (!isCloud()) return;

  await prisma.emailCeilingUnit.create({ data: { organizationId, kind } });

  const ceiling = await getEmailCeiling(organizationId, prisma);
  if (!ceiling.allowed) await announceReached(organizationId);
}
