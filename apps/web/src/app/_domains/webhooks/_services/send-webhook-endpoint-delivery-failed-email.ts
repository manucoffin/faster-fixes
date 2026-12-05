import {
  WebhookEndpointDeliveryFailedEmail,
  type WebhookEndpointDeliveryFailedEmailProps,
} from "@/lib/mailer/templates/webhook-endpoint-delivery-failed";
import { mailer } from "@/lib/mailer/client";
import type { Mailer } from "@/lib/mailer/types";
import { render } from "@react-email/components";
import { prisma } from "@workspace/db";
import { createElement } from "react";

import { WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS } from "../_helpers/webhook-limits";
import {
  findWebhookEndpointForEmail,
  formatWebhookEmailDay,
  sendWebhookEndpointEmailToRecipients,
} from "./_webhook-endpoint-email";

/**
 * Tells the owners and admins of a Webhook endpoint's Organization that a
 * Delivery to it failed its eighth Attempt, and the day it becomes Disabled if
 * nothing succeeds. The endpoint is read again: deleted, recovered or already
 * Disabled since the request, it sends nothing.
 */
export async function sendWebhookEndpointDeliveryFailedEmail(
  { endpointId }: { endpointId: string },
  db: typeof prisma = prisma,
  mail: Mailer = mailer,
) {
  const endpoint = await findWebhookEndpointForEmail(endpointId, db);
  if (!endpoint) return { sent: false, reason: "endpoint_deleted" } as const;
  // A success ended the streak, or Faster Fixes or a Member disabled it: the
  // date the email gives no longer holds.
  if (!endpoint.failingSince || endpoint.disabledAt) {
    return { sent: false, reason: "not_failing" } as const;
  }
  if (endpoint.recipients.length === 0) {
    return { sent: false, reason: "no_recipient" } as const;
  }

  const disabledOn = new Date(
    endpoint.failingSince.getTime() + WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS,
  );
  const body = await render(
    createElement<WebhookEndpointDeliveryFailedEmailProps>(
      WebhookEndpointDeliveryFailedEmail,
      {
        endpointUrl: endpoint.url,
        endpointDescription: endpoint.description ?? undefined,
        disabledOn: formatWebhookEmailDay(disabledOn),
        endpointLink: endpoint.link,
      },
    ),
  );
  const result = await sendWebhookEndpointEmailToRecipients(
    {
      recipients: endpoint.recipients,
      subject: "A webhook endpoint is failing",
      body,
    },
    mail,
  );
  return { sent: true, ...result } as const;
}
