import { mailer } from "@/lib/mailer/client";
import { SENDER_EMAIL } from "@/lib/mailer/constants";
import type { Mailer } from "@/lib/mailer/types";
import { getAppUrl } from "@/utils/url/get-app-url";
import { prisma } from "@workspace/db";

/** The Member roles told about a failing Webhook endpoint, whoever created it. */
const RECIPIENT_ROLES = ["owner", "admin"];

/**
 * Reads a Webhook endpoint again, as an email about it is sent, with the
 * addresses of its Organization's owners and admins. Null once it is deleted.
 */
export async function findWebhookEndpointForEmail(
  endpointId: string,
  db: typeof prisma = prisma,
) {
  const endpoint = await db.webhookEndpoint.findUnique({
    where: { id: endpointId },
    select: {
      id: true,
      url: true,
      description: true,
      disabledAt: true,
      disabledCause: true,
      failingSince: true,
      payloadVersion: true,
      organization: {
        select: {
          members: {
            where: { role: { in: RECIPIENT_ROLES } },
            select: { user: { select: { email: true } } },
          },
        },
      },
    },
  });
  if (!endpoint) return null;

  const recipients = [
    ...new Set(
      endpoint.organization.members
        .map((member) => member.user.email.toLowerCase().trim())
        .filter(Boolean),
    ),
  ];
  return {
    ...endpoint,
    recipients,
    link: `${getAppUrl()}/integrations/webhooks/${endpoint.id}`,
  };
}

/**
 * Sends one rendered email to every recipient. Settled one by one, so an
 * address the mailer refuses does not keep the others from being told; if
 * every send failed, it throws so the durable function retries.
 */
export async function sendWebhookEndpointEmailToRecipients(
  {
    recipients,
    subject,
    body,
  }: { recipients: string[]; subject: string; body: string },
  mail: Mailer = mailer,
) {
  const results = await Promise.allSettled(
    recipients.map((to) =>
      mail.emails.send({ from: SENDER_EMAIL, to, subject, body }),
    ),
  );
  const rejections = results.filter(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  const delivered = results.length - rejections.length;
  const [firstRejection] = rejections;
  if (delivered === 0 && firstRejection) throw firstRejection.reason;
  const failed = rejections.length;
  return { delivered, failed };
}

export function formatWebhookEmailDay(date: Date) {
  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
