import type { WebhookEndpointCoverage } from "../_types/webhook-endpoint-coverage";
import type { WebhookEventType } from "../_types/webhook-event-type";

/**
 * One line naming what an endpoint is sent and for which Projects, as the
 * list row and the endpoint header show it.
 */
export function getWebhookEndpointSummary({
  eventTypes,
  coverage,
}: {
  eventTypes: WebhookEventType[];
  coverage: WebhookEndpointCoverage;
}): string {
  if (coverage.kind === "none") {
    return "No projects selected. Receives nothing.";
  }
  const projects =
    coverage.kind === "all"
      ? "All projects"
      : coverage.projects.map((project) => project.name).join(", ");
  return `${eventTypes.join(", ")} · ${projects}`;
}
