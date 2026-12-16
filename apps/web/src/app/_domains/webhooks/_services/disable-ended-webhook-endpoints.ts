import { isApiV1Enabled } from "@/server/api-tokens/is-api-v1-enabled";
import { prisma } from "@workspace/db";

import type { WebhookEndpointDisabledCause } from "../_types/webhook-endpoint-disabled-cause";
import {
  requestWebhookEndpointEmail,
  type WebhookEndpointEmail,
} from "./request-webhook-endpoint-email";

const FASTER_FIXES_CAUSE: WebhookEndpointDisabledCause = "faster_fixes";

/**
 * While REST API v1 is turned off, disables every enabled version 1 Webhook
 * endpoint with the cause `faster_fixes` and asks for the "endpoint
 * Disabled" email, which then says that Payload version 1 has ended. With
 * the switch on it does nothing, and it never enables an endpoint again.
 */
export async function disableEndedWebhookEndpoints(
  {
    now = new Date(),
    apiV1Enabled = isApiV1Enabled(),
  }: { now?: Date; apiV1Enabled?: boolean } = {},
  db: typeof prisma = prisma,
  requestEmail: (
    email: WebhookEndpointEmail,
    endpointId: string,
  ) => Promise<void> = requestWebhookEndpointEmail,
) {
  if (apiV1Enabled) return { disabledEndpointIds: [] };

  const endpoints = await db.webhookEndpoint.findMany({
    where: { payloadVersion: 1, disabledAt: null },
    select: { id: true },
  });

  const disabledEndpointIds: string[] = [];
  for (const { id } of endpoints) {
    // Conditional, so an endpoint a Member disabled meanwhile keeps its cause
    // and a retry of the job emails no one twice.
    const { count } = await db.webhookEndpoint.updateMany({
      where: { id, payloadVersion: 1, disabledAt: null },
      data: {
        disabledAt: now,
        disabledCause: FASTER_FIXES_CAUSE,
        disabledById: null,
      },
    });
    if (count === 0) continue;
    disabledEndpointIds.push(id);
    await requestEmail("endpointDisabled", id);
  }
  return { disabledEndpointIds };
}
