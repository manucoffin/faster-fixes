import { findApiToken } from "../../api-tokens/find-api-token";
import { type ApiCaller, apiCallerOf } from "../api-caller";
import { updateApiTokenLastUsed } from "../update-api-token-last-used";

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
