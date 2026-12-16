import { ForbiddenError } from "@/server/errors/domain-errors";
import { canManageWebhooks } from "../_helpers/can-manage-webhooks";
import type { WebhookManager } from "../_types/webhook-manager";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";

/**
 * Refuses anyone but an `owner` or `admin` Member of the Organization, or an
 * API token of it covering every Project.
 */
export async function requireWebhookManager(
  { organizationId, ...manager }: { organizationId: string } & WebhookManager,
  store: WebhookEndpointStore,
) {
  if ("apiToken" in manager) {
    if (!manager.apiToken.coversEveryProject) {
      throw new WebhooksCoverageRequiredError();
    }
    if (manager.apiToken.organizationId !== organizationId) {
      throw new ForbiddenError("Access denied.");
    }
    return;
  }
  const role = await store.findMemberRole({
    organizationId,
    userId: manager.userId,
  });
  if (!canManageWebhooks(role)) {
    throw new ForbiddenError("Access denied.");
  }
}
