import { NotFoundError } from "@/server/errors/domain-errors";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";

/**
 * Returns the chosen list of an endpoint's coverage, without duplicates and
 * empty when it covers every Project, after checking that each one is a
 * Project of the Organization.
 */
export async function requireWebhookEndpointProjects(
  {
    organizationId,
    coversAllProjects,
    projectIds,
  }: {
    organizationId: string;
    coversAllProjects: boolean;
    projectIds: string[];
  },
  store: WebhookEndpointStore,
) {
  const chosenProjectIds = coversAllProjects ? [] : [...new Set(projectIds)];
  if (chosenProjectIds.length > 0) {
    const found = await store.findProjectIds({
      organizationId,
      projectIds: chosenProjectIds,
    });
    if (found.length !== chosenProjectIds.length) {
      throw new NotFoundError("Project not found.");
    }
  }
  return chosenProjectIds;
}
