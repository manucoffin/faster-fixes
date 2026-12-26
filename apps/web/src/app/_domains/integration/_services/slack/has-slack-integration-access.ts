import { checkFeatureAccess } from "@/server/auth/subscription";
import { prisma } from "@workspace/db";

/**
 * Whether the Plan of the Organization includes the Slack Integration.
 * The denial metadata is dropped on purpose: the route maps every refusal to
 * the same `?error=upgrade_required`.
 */
export async function hasSlackIntegrationAccess(organizationId: string) {
  const featureAccess = await checkFeatureAccess(
    organizationId,
    "slackIntegration",
    prisma,
  );

  return featureAccess.allowed;
}

export type HasSlackIntegrationAccessOutput = Awaited<
  ReturnType<typeof hasSlackIntegrationAccess>
>;
