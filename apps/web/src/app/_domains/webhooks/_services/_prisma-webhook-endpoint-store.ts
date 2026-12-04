import { prisma } from "@workspace/db";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";

/** The production Webhook endpoint store. */
export function prismaWebhookEndpointStore(
  db: typeof prisma = prisma,
): WebhookEndpointStore {
  return {
    async findMemberRole({ organizationId, userId }) {
      const member = await db.member.findFirst({
        where: { organizationId, userId },
        select: { role: true },
      });
      return member?.role ?? null;
    },
    async listEndpoints(organizationId) {
      const endpoints = await db.webhookEndpoint.findMany({
        where: { organizationId },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          organizationId: true,
          url: true,
          description: true,
          eventTypes: true,
          coversAllProjects: true,
          disabledAt: true,
          disabledCause: true,
          createdAt: true,
          projects: {
            select: { project: { select: { id: true, name: true } } },
            orderBy: { project: { name: "asc" } },
          },
        },
      });
      return endpoints.map(({ projects, ...endpoint }) => ({
        ...endpoint,
        projects: projects.map(({ project }) => project),
      }));
    },
  };
}
