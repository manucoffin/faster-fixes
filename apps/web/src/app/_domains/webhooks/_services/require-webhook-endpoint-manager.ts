import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { canManageWebhooks } from "../_helpers/can-manage-webhooks";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";

/**
 * Loads an endpoint for an `owner` or `admin` of its own Organization, read
 * from the row and never supplied by the caller. A missing endpoint and one
 * of an Organization the caller is not a Member of are both "not found", so
 * an id reveals nothing; a `member` of its Organization is refused.
 */
export async function requireWebhookEndpointManager(
  { endpointId, userId }: { endpointId: string; userId: string },
  store: WebhookEndpointStore,
) {
  const endpoint = await store.findEndpoint(endpointId);
  const role = endpoint
    ? await store.findMemberRole({
        organizationId: endpoint.organizationId,
        userId,
      })
    : null;

  if (!endpoint || role === null) {
    throw new NotFoundError("Endpoint not found.");
  }
  if (!canManageWebhooks(role)) {
    throw new ForbiddenError("Access denied.");
  }
  return endpoint;
}
