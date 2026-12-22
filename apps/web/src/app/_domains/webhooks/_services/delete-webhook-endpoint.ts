import type { WebhookManager } from "../_types/webhook-manager";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { DeleteWebhookEndpointInput } from "./delete-webhook-endpoint.schema";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";

type DeleteWebhookEndpointDependencies = {
  store: WebhookEndpointStore;
};

/**
 * Removes an endpoint for good, for a Member or an API token, with its
 * coverage, Signing secrets, Deliveries and Attempts. Allowed on every Plan and while the encryption key
 * is missing, so an Organization can always clean up. It cancels nothing
 * actively: an Attempt under way finds its endpoint missing.
 */
export async function deleteWebhookEndpoint(
  { endpointId, ...manager }: DeleteWebhookEndpointInput & WebhookManager,
  {
    store = prismaWebhookEndpointStore(),
  }: Partial<DeleteWebhookEndpointDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, ...manager },
    store,
  );

  await store.deleteEndpoint(endpoint.id);

  return { id: endpoint.id };
}
