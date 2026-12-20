import { verifyJwsAccessToken } from "better-auth/oauth2";

import type { McpSignIn } from "./mcp-sign-in";

/** The claim of an access token that names the Organization of its connection. */
export const MCP_ORGANIZATION_CLAIM = "organization_id";

/** What a valid access token says of its MCP connection. */
export type McpAccessTokenClaims = {
  userId: string;
  clientId: string;
  organizationId: string;
  /** To the second, as the token says it. */
  issuedAt: Date;
};

/** Checks an access token, and answers its claims or `null`. */
export type VerifyMcpAccessToken = (
  token: string,
) => Promise<McpAccessTokenClaims | null>;

/** How the keys are read: in-process, never by address. */
type ReadJwks = Exclude<
  Parameters<typeof verifyJwsAccessToken>[1]["jwksFetch"],
  string
>;

type AuthorizationServer = {
  $context: Promise<{ baseURL: string }>;
  api: { getJwks: ReadJwks };
};

/**
 * Verifies an access token of the MCP server: signed by one of our keys,
 * issued by our authorization server, for `/api/mcp`, not expired. The keys
 * are read from the authorization server in-process, never over HTTP, and
 * cached under one key, refetched when a token names an unknown one.
 *
 * The `scope` claim is not read, on purpose (ADR-0042): the rights of a call
 * are those of its consent at the moment of the call.
 */
export function createMcpAccessTokenVerifier({
  auth,
  signIn,
}: {
  /** Resolved at the first call, so that building the app builds no auth. */
  auth: () => Promise<AuthorizationServer>;
  signIn: McpSignIn;
}): VerifyMcpAccessToken {
  const jwksCacheKey = {};
  return async (token) => {
    const server = await auth();
    const { baseURL } = await server.$context;
    let payload: Record<string, unknown>;
    try {
      payload = await verifyJwsAccessToken(token, {
        jwksFetch: () => server.api.getJwks(),
        jwksCacheKey,
        verifyOptions: {
          issuer: baseURL,
          audience: signIn.resource,
          requiredClaims: ["sub", "azp", "iat", MCP_ORGANIZATION_CLAIM],
        },
      });
    } catch {
      return null;
    }

    // A sender-constrained token needs its DPoP proof checked, which this
    // server does not do: no client of ours is given one.
    if (payload.cnf !== undefined) return null;

    const { sub, azp, iat } = payload;
    const organizationId = payload[MCP_ORGANIZATION_CLAIM];
    if (
      typeof sub !== "string" ||
      typeof azp !== "string" ||
      typeof iat !== "number" ||
      typeof organizationId !== "string"
    ) {
      return null;
    }
    return {
      userId: sub,
      clientId: azp,
      organizationId,
      issuedAt: new Date(iat * 1000),
    };
  };
}
