import { ForbiddenError } from "@/server/errors/domain-errors";

/**
 * Refuses an action a Plan without webhooks does not allow: every change but
 * deletion. Reading, revealing and deleting never call it.
 */
export async function requireWebhooksFeature(
  organizationId: string,
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>,
) {
  if (!(await hasWebhooksFeature(organizationId))) {
    throw new ForbiddenError("Webhooks are available on Pro and Agency.");
  }
}
