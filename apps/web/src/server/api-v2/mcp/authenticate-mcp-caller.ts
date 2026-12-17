import type { VerifyMcpAccessToken } from "@/server/auth/mcp-access-token";
import {
  MCP_CONNECTION_SCOPES,
  narrowScopesToRole,
} from "@/server/auth/mcp-permission-groups";

import { findApiToken } from "../../api-tokens/find-api-token";
import type { ApiTokenScope } from "../../api-tokens/has-api-token-scope";
import { type ApiCaller, apiCallerOf } from "../api-caller";
import { updateApiTokenLastUsed } from "../update-api-token-last-used";
import type {
  McpConnectionKey,
  McpConnectionStore,
  StoredMcpConnection,
} from "./mcp-connection-store";

/**
 * Who calls a tool: its Organization, the scopes it holds, the Projects it
 * reaches, and its Actor, an API token or a Member. The shape the v2
 * operations the tools share take.
 */
export type McpCaller = ApiCaller;

/**
 * The one step that turns a request into its caller, `null` when it carries
 * no usable credential. Replaceable as a whole, so that another credential
 * can be accepted without touching a tool.
 */
export type AuthenticateMcpCaller = (
  request: Request,
) => Promise<McpCaller | null>;

/**
 * Authenticates with an API token, `ff_api_` or `ff_agent_`, through the
 * lookup v2 uses, and records its last use. The last v1 call is not
 * recorded: MCP is not v1.
 */
export const authenticateWithApiToken: AuthenticateMcpCaller = async (
  request,
) => {
  const apiToken = await findApiToken(request.headers.get("Authorization"));
  if (!apiToken) return null;

  // Not awaited: the stamp is usage telemetry, and a slow or failing write on
  // it must not slow down or fail the request it describes.
  updateApiTokenLastUsed(apiToken.id).catch(() => {});
  return apiCallerOf(apiToken);
};

/** Whether the User is banned at `now`: a ban past its end no longer holds. */
function isBanned(
  user: { banned: boolean; banExpires: Date | null },
  now: Date,
) {
  return user.banned && !(user.banExpires && user.banExpires <= now);
}

/**
 * The caller an MCP connection makes, `null` when it no longer holds: no
 * consent, no membership, or a banned User. Its rights are the scopes of the
 * consent narrowed by the Role of the moment, never the token's `scope`
 * claim (ADR-0042). It reaches every Project of the Organization.
 */
export function mcpConnectionCallerOf({
  key,
  connection,
  now,
}: {
  key: McpConnectionKey;
  connection: StoredMcpConnection | null;
  now: Date;
}): McpCaller | null {
  if (!connection?.role || !connection.user) return null;
  if (isBanned(connection.user, now)) return null;

  const scopes = connection.scopes.filter((scope) =>
    MCP_CONNECTION_SCOPES.includes(scope as ApiTokenScope),
  );
  return {
    organizationId: key.organizationId,
    scopes: narrowScopesToRole(scopes, connection.role),
    projects: connection.projects,
    coveredProjectIds: null,
    actor: {
      kind: "user",
      userId: key.userId,
      // A document with no name still names its client by its address.
      clientName: connection.clientName ?? key.clientId,
    },
  };
}

/**
 * Authenticates with the access token of an MCP connection: the token's
 * signature, audience and expiry first, then the connection, read at each
 * call so that an ending, a removal, a demotion or a ban holds at the next
 * one. Records the last use without awaiting it.
 */
export function createAuthenticateWithMcpConnection({
  verifyAccessToken,
  store,
}: {
  verifyAccessToken: VerifyMcpAccessToken;
  store: McpConnectionStore;
}): AuthenticateMcpCaller {
  return async (request) => {
    const token = readBearer(request.headers.get("Authorization"));
    if (!token) return null;
    const key = await verifyAccessToken(token);
    if (!key) return null;

    const now = new Date();
    const connection = await store.findConnection(key);
    const caller = mcpConnectionCallerOf({ key, connection, now });
    if (!caller || !connection) return null;

    // Not awaited, as for an API token: telemetry must not slow the call.
    store.recordLastUse(connection.consentId, now).catch(() => {});
    return caller;
  };
}

function readBearer(authorization: string | null) {
  return authorization?.match(/^Bearer\s+(\S+)\s*$/i)?.[1] ?? null;
}

/**
 * Picks the path by credential: `ff_api_` and `ff_agent_` are API tokens,
 * any other `ff_` is refused, and any other bearer is an MCP connection's
 * access token, when this instance offers sign-in.
 */
export function createAuthenticateMcpCaller({
  apiToken,
  mcpConnection,
}: {
  apiToken: AuthenticateMcpCaller;
  /** `null` when this instance offers no sign-in. */
  mcpConnection: AuthenticateMcpCaller | null;
}): AuthenticateMcpCaller {
  return async (request) => {
    const token = readBearer(request.headers.get("Authorization"));
    if (!token) return null;
    if (token.startsWith("ff_api_") || token.startsWith("ff_agent_")) {
      return apiToken(request);
    }
    if (token.startsWith("ff_")) return null;
    return mcpConnection ? mcpConnection(request) : null;
  };
}
