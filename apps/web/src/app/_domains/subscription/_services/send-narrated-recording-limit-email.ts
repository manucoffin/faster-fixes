import { mailer } from "@/lib/mailer/client";
import { SENDER_EMAIL } from "@/lib/mailer/constants";
import {
  NarratedRecordingLimitReachedEmail,
  type NarratedRecordingLimitReachedEmailProps,
} from "@/lib/mailer/templates/narrated-recording-limit-reached";
import type { Mailer } from "@/lib/mailer/types";
import { getNarratedRecordingAllowance } from "@/server/auth/subscription";
import { getAppUrl } from "@/utils/url/get-app-url";
import { render } from "@react-email/components";
import { prisma } from "@workspace/db";
import { createElement } from "react";

// The free Plan's total never starts again, so its window is one for good.
const FREE_PLAN_WINDOW_KEY = "total";

/**
 * Tells the Organization's owners, once per window, that it reached its count
 * of narrated Recordings: once per month on a paid Plan, once ever on the free
 * Plan. The allowance is asked again, so a place freed since the upload sends
 * nothing. The notice is claimed before the send: two uploads reaching the
 * count together send one email, and a failed send is not retried.
 */
export async function sendNarratedRecordingLimitEmail(
  { organizationId }: { organizationId: string },
  db: typeof prisma = prisma,
  mail: Mailer = mailer,
) {
  const allowance = await getNarratedRecordingAllowance(organizationId, db);
  const { count } = allowance;
  if (!count || allowance.allowed) {
    return { sent: false, reason: "not_reached" } as const;
  }

  const organization = await db.organization.findUnique({
    where: { id: organizationId },
    select: {
      name: true,
      members: {
        where: { role: "owner" },
        select: { user: { select: { email: true } } },
      },
    },
  });
  const recipients = [
    ...new Set(
      (organization?.members ?? [])
        .map((member) => member.user.email.toLowerCase().trim())
        .filter(Boolean),
    ),
  ];
  if (!organization || recipients.length === 0) {
    return { sent: false, reason: "no_owner" } as const;
  }

  const windowKey =
    count.basis === "month"
      ? count.monthStartedAt.toISOString()
      : FREE_PLAN_WINDOW_KEY;
  // An insert the unique pair refuses: only the first claim of a window wins.
  const claim = await db.narratedRecordingLimitNotice.createMany({
    data: [{ organizationId, windowKey }],
    skipDuplicates: true,
  });
  if (claim.count === 0) {
    return { sent: false, reason: "already_sent" } as const;
  }

  const body = await render(
    createElement<NarratedRecordingLimitReachedEmailProps>(
      NarratedRecordingLimitReachedEmail,
      {
        organizationName: organization.name,
        limit: count.limit,
        startsAgainOn:
          count.basis === "month"
            ? formatDay(count.monthStartsAgainAt)
            : undefined,
        billingLink: `${getAppUrl()}/organization/billing`,
      },
    ),
  );

  // Settled one by one, so an address the mailer refuses does not keep the
  // other owners from being told.
  const results = await Promise.allSettled(
    recipients.map((to) =>
      mail.emails.send({
        from: SENDER_EMAIL,
        to,
        subject: "Narrated recording limit reached",
        body,
      }),
    ),
  );

  return {
    sent: true,
    windowKey,
    delivered: results.filter((result) => result.status === "fulfilled").length,
    failed: results.filter((result) => result.status === "rejected").length,
  } as const;
}

function formatDay(date: Date) {
  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export type SendNarratedRecordingLimitEmailOutput = Awaited<
  ReturnType<typeof sendNarratedRecordingLimitEmail>
>;
