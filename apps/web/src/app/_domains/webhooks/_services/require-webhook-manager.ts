import { ForbiddenError } from "@/server/errors/domain-errors";
import { canManageWebhooks } from "../_helpers/can-manage-webhooks";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";

/** Refuses anyone but an `owner` or `admin` Member of the Organization. */
export async function requireWebhookManager(
  { organizationId, userId }: { organizationId: string; userId: string },
  store: WebhookEndpointStore,
) {
  const role = await store.findMemberRole({ organizationId, userId });
  if (!canManageWebhooks(role)) {
    throw new ForbiddenError("Access denied.");
  }
}
