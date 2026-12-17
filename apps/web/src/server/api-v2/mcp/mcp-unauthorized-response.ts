import type { McpSignIn } from "@/server/auth/mcp-sign-in";

import { unauthorizedProblem } from "../create-api-v2-app";
import { problemResponse } from "../problem";

/** What the `Authorization` header holds, as far as a refusal cares. */
function readCredential(authorization: string | null) {
  const match = authorization?.match(/^Bearer\s+(\S+)\s*$/i);
  if (!match?.[1]) return { kind: "none" } as const;
  // `ff_api_`, `ff_agent_` and any other `ff_` are ours: a sign-in would not
  // fix them.
  if (match[1].startsWith("ff_")) return { kind: "api-token" } as const;
  return { kind: "access-token" } as const;
}

/**
 * The `401` of `/api/mcp`, by credential. A request with no credential, or
 * one that is not a bearer token, is told where to sign in (RFC 9728); an
 * access token that does not hold is told so with `invalid_token`; an `ff_`
 * token gets the plain `401` of v2, since it is the token to look at. With no
 * sign-in on this instance, every refusal is the plain one. Each keeps the v2
 * problem body.
 */
export function unauthorizedMcpResponse({
  authorization,
  requestId,
  signIn,
}: {
  authorization: string | null;
  requestId: string;
  signIn: McpSignIn | null;
}) {
  const credential = readCredential(authorization);
  if (!signIn || credential.kind === "api-token") {
    return unauthorizedProblem(requestId);
  }

  const resourceMetadata = `resource_metadata="${signIn.resourceMetadataUrl}"`;
  if (credential.kind === "none") {
    return problemResponse({
      status: 401,
      code: "unauthorized",
      detail:
        "No credential was sent. Sign in through the authorization server the `WWW-Authenticate` header names, or send an API token as `Authorization: Bearer <token>`.",
      requestId,
      headers: { "WWW-Authenticate": `Bearer ${resourceMetadata}` },
    });
  }
  return problemResponse({
    status: 401,
    code: "unauthorized",
    detail:
      "The access token is invalid, expired or revoked, or its MCP connection has ended. Sign in again.",
    requestId,
    headers: {
      "WWW-Authenticate": `Bearer error="invalid_token", ${resourceMetadata}`,
    },
  });
}
