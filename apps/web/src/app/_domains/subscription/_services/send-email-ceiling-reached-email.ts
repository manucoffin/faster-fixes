import { mailer } from "@/lib/mailer/client";
import { SENDER_EMAIL } from "@/lib/mailer/constants";
import {
  EmailCeilingReachedEmail,
  type EmailCeilingReachedEmailProps,
} from "@/lib/mailer/templates/email-ceiling-reached";
import { renderEmail } from "@/lib/mailer/render-email";
import type { Mailer } from "@/lib/mailer/types";
import { getEmailCeiling } from "@/server/auth/subscription";
import { getAppUrl } from "@/utils/url/get-app-url";
import { prisma } from "@workspace/db";
import { createElement } from "react";

const NOTIFIED_ROLES = ["owner", "admin"];

/**
 * Tells the Organization's `owner` and `admin` Members, once per period, that
 * it reached its Email ceiling and that emails to Reviewers have stopped. The
 * ceiling is asked again, so a raised override or a new period sends nothing.
 * The notice is claimed before the send: two announcements send one email, and
 * a failed send is not retried. This email is not counted by the ceiling.
 */
export async function sendEmailCeilingReachedEmail(
  { organizationId }: { organizationId: string },
  db: typeof prisma = prisma,
  mail: Mailer = mailer,
) {
  const ceiling = await getEmailCeiling(organizationId, db);
  // Off the cloud there is no ceiling, hence no limit and no reset.
  if (ceiling.allowed || ceiling.limit === null || !ceiling.resetsAt) {
    return { sent: false, reason: "not_reached" } as const;
  }

  const organization = await db.organization.findUnique({
    where: { id: organizationId },
    select: {
      name: true,
      members: {
        where: { role: { in: NOTIFIED_ROLES } },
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
    return { sent: false, reason: "no_recipient" } as const;
  }

  // The reset instant names the period: it moves with a new period and with a
  // Plan change that starts a billing period.
  const periodKey = ceiling.resetsAt.toISOString();
  // An insert the unique pair refuses: only the first claim of a period wins.
  const claim = await db.emailCeilingNotice.createMany({
    data: [{ organizationId, periodKey }],
    skipDuplicates: true,
  });
  if (claim.count === 0) {
    return { sent: false, reason: "already_sent" } as const;
  }

  const { html, text } = await renderEmail(
    createElement<EmailCeilingReachedEmailProps>(EmailCeilingReachedEmail, {
      organizationName: organization.name,
      limit: ceiling.limit,
      resetsOn: formatDay(ceiling.resetsAt),
      settingsLink: `${getAppUrl()}/organization`,
    }),
  );

  // Settled one by one, so an address the mailer refuses does not keep the
  // others from being told.
  const results = await Promise.allSettled(
    recipients.map((to) =>
      mail.emails.send({
        from: SENDER_EMAIL,
        to,
        subject: "Emails to Reviewers have stopped",
        body: html,
        text,
      }),
    ),
  );

  return {
    sent: true,
    periodKey,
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

export type SendEmailCeilingReachedEmailOutput = Awaited<
  ReturnType<typeof sendEmailCeilingReachedEmail>
>;
