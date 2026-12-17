import type { FeedbackClient, WidgetConfig } from "@fasterfixes/core";

/**
 * Who the Widget mounts for, or `null` when nothing mounts: `reviewerToken` is
 * the token it then sends, or `null` for a visitor of an Open origin, who
 * reads without one. A config without `reviewer` comes from a server older
 * than Open origins and takes the token as it always did.
 */
export function resolveIdentity(
  reviewerToken: string | null,
  config: WidgetConfig | null,
) {
  if (config?.enabled !== true) return null;
  if (config.reviewer === "deactivated") return null;
  if (reviewerToken && config.reviewer !== "unknown") return { reviewerToken };
  // No token, or one the server does not accept: a visitor, on an Open
  // origin only. Sending the unknown token would have every request refused.
  return config.openOrigin === true ? { reviewerToken: null } : null;
}

/**
 * The config and identity the Widget mounts with. Asks the server what the browser's token is worth here. With no token, only
 * the visitor operation is asked, which a client injected before Open origins
 * lacks. Never rejects: a failure, and the `404` of a server older than the
 * visitor operation, mount nothing.
 */
export async function resolveWidgetStart(
  client: Pick<FeedbackClient, "getConfig" | "getVisitorAccess">,
  reviewerToken: string | null,
) {
  try {
    if (reviewerToken) {
      const config = await client.getConfig(reviewerToken);
      const identity = resolveIdentity(reviewerToken, config);
      return identity && { config, ...identity };
    }
    if (!client.getVisitorAccess) return null;
    const access = await client.getVisitorAccess();
    if (!access.open) return null;
    const identity = resolveIdentity(null, access.config);
    return identity && { config: access.config, ...identity };
  } catch {
    return null;
  }
}
