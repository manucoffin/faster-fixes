import {
  WebhookEndpointDisabledEmail,
  type WebhookEndpointDisabledEmailProps,
} from "@/lib/mailer/templates/webhook-endpoint-disabled";
import { mailer } from "@/lib/mailer/client";
import { isApiV1Enabled } from "@/server/api-tokens/is-api-v1-enabled";
import type { Mailer } from "@/lib/mailer/types";
import { render } from "@react-email/components";
import { prisma } from "@workspace/db";
import { createElement } from "react";

import { getWebhookEndpointDisabledReason } from "../_helpers/get-webhook-endpoint-disabled-reason";
import type { WebhookEndpointDisabledCause } from "../_types/webhook-endpoint-disabled-cause";
import {
  findWebhookEndpointForEmail,
  sendWebhookEndpointEmailToRecipients,
} from "./_webhook-endpoint-email";

const FASTER_FIXES_CAUSE: WebhookEndpointDisabledCause = "faster_fixes";

/**
 * Tells the owners and admins of a Webhook endpoint's Organization that Faster
 * Fixes disabled it: after 5 days of failed Attempts, or because Payload
 * version 1 has ended with REST API v1. The endpoint is read again: deleted,
 * enabled again, or Disabled by a Member since, it sends nothing.
 */
export async function sendWebhookEndpointDisabledEmail(
  {
    endpointId,
    apiV1Enabled = isApiV1Enabled(),
  }: { endpointId: string; apiV1Enabled?: boolean },
  db: typeof prisma = prisma,
  mail: Mailer = mailer,
) {
  const endpoint = await findWebhookEndpointForEmail(endpointId, db);
  if (!endpoint) return { sent: false, reason: "endpoint_deleted" } as const;
  if (!endpoint.disabledAt || endpoint.disabledCause !== FASTER_FIXES_CAUSE) {
    return { sent: false, reason: "not_disabled_by_faster_fixes" } as const;
  }
  if (endpoint.recipients.length === 0) {
    return { sent: false, reason: "no_recipient" } as const;
  }

  const body = await render(
    createElement<WebhookEndpointDisabledEmailProps>(
      WebhookEndpointDisabledEmail,
      {
        endpointUrl: endpoint.url,
        endpointDescription: endpoint.description ?? undefined,
        endpointLink: endpoint.link,
        reason:
          getWebhookEndpointDisabledReason(endpoint, apiV1Enabled) ===
          "payload_version_ended"
            ? "payload_version_ended"
            : "failures",
      },
    ),
  );
  const result = await sendWebhookEndpointEmailToRecipients(
    {
      recipients: endpoint.recipients,
      subject: "A webhook endpoint was disabled",
      body,
    },
    mail,
  );
  return { sent: true, ...result } as const;
}
