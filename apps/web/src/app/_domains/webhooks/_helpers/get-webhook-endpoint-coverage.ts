import type { WebhookEndpointCoverage } from "../_types/webhook-endpoint-coverage";

export function getWebhookEndpointCoverage({
  coversAllProjects,
  projects,
}: {
  coversAllProjects: boolean;
  projects: { id: string; name: string }[];
}): WebhookEndpointCoverage {
  if (coversAllProjects) return { kind: "all" };
  if (projects.length === 0) return { kind: "none" };
  return { kind: "projects", projects };
}
