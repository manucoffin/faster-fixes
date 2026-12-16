import {
  type AuthenticatedApiToken,
  findApiToken,
} from "../../api-tokens/find-api-token";
import { updateApiTokenLastUsed } from "../update-api-token-last-used";

/**
 * Who calls a tool: who acts, the scopes they hold and the Projects they
 * cover. Today an API token, the shape every v2 operation already takes.
 */
export type McpCaller = AuthenticatedApiToken;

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
  return apiToken;
};
