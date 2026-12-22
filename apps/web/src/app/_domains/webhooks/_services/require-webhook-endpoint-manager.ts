import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { canManageWebhooks } from "../_helpers/can-manage-webhooks";
import type { WebhookManager } from "../_types/webhook-manager";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";

/**
 * Loads an endpoint for an `owner` or `admin` of its own Organization, or an
 * API token of it covering every Project, the Organization read from the row
 * and never supplied by the caller. A missing endpoint and one of another
 * Organization are both "not found", so an id reveals nothing; a `member` of
 * its Organization is refused, and a restricted token before any read.
 */
export async function requireWebhookEndpointManager(
  { endpointId, ...manager }: { endpointId: string } & WebhookManager,
  store: WebhookEndpointStore,
) {
  if ("apiToken" in manager && !manager.apiToken.coversEveryProject) {
    throw new WebhooksCoverageRequiredError();
  }

  const endpoint = await store.findEndpoint(endpointId);
  if (!endpoint) {
    throw new NotFoundError("Endpoint not found.");
  }

  if ("apiToken" in manager) {
    if (manager.apiToken.organizationId !== endpoint.organizationId) {
      throw new NotFoundError("Endpoint not found.");
    }
    return endpoint;
  }

  const role = await store.findMemberRole({
    organizationId: endpoint.organizationId,
    userId: manager.userId,
  });
  if (role === null) {
    throw new NotFoundError("Endpoint not found.");
  }
  if (!canManageWebhooks(role)) {
    throw new ForbiddenError("Access denied.");
  }
  return endpoint;
}
