import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import { WebhookProjectNotFoundError } from "../_helpers/webhook-refusal-errors";

/**
 * Returns the chosen list of an endpoint's coverage, without duplicates and
 * empty when it covers every Project, after checking that each one is a
 * Project of the Organization. A refusal names the first id that is not, by
 * its place in `projectIds`.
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
      const known = new Set(found);
      throw new WebhookProjectNotFoundError(
        projectIds.findIndex((projectId) => !known.has(projectId)),
      );
    }
  }
  return chosenProjectIds;
}
