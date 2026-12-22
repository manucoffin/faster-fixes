/**
 * The seam the MCP connection tests go through: the app's authorization
 * server on Better Auth's in-memory adapter, the discovery documents and
 * `/api/mcp`, behind one `fetch` that routes like the app. No server, no
 * network, no database: a client's metadata document is injected.
 *
 * Test-only module: nothing under `src/` imports it at runtime. A test file
 * that reaches `/api/mcp` mocks `@workspace/db` before importing it.
 */

import { createHash } from "node:crypto";

import type { ClientMetadataResourceFetch } from "@better-auth/oauth-provider";
import { getAuthTables } from "@better-auth/core/db";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { admin, organization } from "better-auth/plugins";

import {
  type AuthenticateMcpCaller,
  authenticateWithApiToken,
  createAuthenticateMcpCaller,
  createAuthenticateWithMcpConnection,
} from "../api-v2/mcp/authenticate-mcp-caller";
import { createMcpApp } from "../api-v2/mcp/create-mcp-app";
import { createInMemoryMcpConnectionStore } from "../api-v2/mcp/in-memory-mcp-connection-store";
import { createMcpAccessTokenVerifier } from "./mcp-access-token";
import { createMcpDiscoveryHandlers } from "./mcp-discovery";
import { readMcpSignIn } from "./mcp-sign-in";
import {
  MCP_AUTHORIZATION_SERVER_DISABLED_PATHS,
  mcpAuthorizationServerPlugins,
} from "./plugins/mcp-authorization-server";

export const TEST_BASE_URL = "https://app.test";

/** The address Claude Code sends as its `client_id`. */
export const CLAUDE_CODE_CLIENT_ID =
  "https://claude.ai/oauth/claude-code-client-metadata";

/** The document Claude Code serves at its `client_id`. */
export const CLAUDE_CODE_CLIENT_DOCUMENT = {
  client_id: CLAUDE_CODE_CLIENT_ID,
  client_name: "Claude Code",
  client_uri: "https://claude.ai",
  redirect_uris: ["http://localhost/callback", "http://127.0.0.1/callback"],
  grant_types: ["authorization_code", "refresh_token"],
  response_types: ["code"],
  token_endpoint_auth_method: "none",
};

type MemoryDatabase = Record<string, Record<string, unknown>[]>;

/** Answers each client document it holds, and `404` for any other address. */
function fetchFromDocuments(
  documents: Record<string, unknown>,
): ClientMetadataResourceFetch {
  return (input) => {
    const url = input instanceof Request ? input.url : String(input);
    const document = documents[url];
    if (!document) return new Response(null, { status: 404 });
    return Response.json(document, {
      headers: { "Cache-Control": "max-age=300" },
    });
  };
}

/**
 * Builds the authorization server of `baseUrl` with its own empty memory,
 * and the `fetch` a scripted client talks to. With a base URL that offers no
 * sign-in, the plugins are left out, as in production. `/api/mcp`
 * authenticates as in production, an API token through the v2 lookup and an
 * MCP connection through its access token and this memory, unless
 * `authenticate` replaces that step.
 */
export function createScriptedMcpServer({
  baseUrl = TEST_BASE_URL,
  clientDocuments = { [CLAUDE_CODE_CLIENT_ID]: CLAUDE_CODE_CLIENT_DOCUMENT },
  authenticate,
  database = {},
}: {
  baseUrl?: string;
  clientDocuments?: Record<string, unknown>;
  authenticate?: AuthenticateMcpCaller;
  /** Rows already stored, by model, to start from a given state. */
  database?: MemoryDatabase;
} = {}) {
  const signIn = readMcpSignIn(baseUrl);
  const options = {
    baseURL: baseUrl,
    secret: "scripted-mcp-client-secret-of-at-least-32-chars",
    emailAndPassword: { enabled: true },
    disabledPaths: signIn ? MCP_AUTHORIZATION_SERVER_DISABLED_PATHS : [],
    plugins: [
      // The tables the app's flow reads: Members and impersonated sessions.
      admin(),
      organization(),
      ...(signIn
        ? mcpAuthorizationServerPlugins({
            signIn,
            fetchClientMetadataResource: fetchFromDocuments(clientDocuments),
          })
        : []),
    ],
    telemetry: { enabled: false },
    logger: { disabled: true },
  } satisfies BetterAuthOptions;

  // The memory adapter refuses a model it has no table for.
  const db: MemoryDatabase = database;
  for (const table of Object.values(getAuthTables(options))) {
    db[table.modelName] ??= [];
  }
  const auth = betterAuth({ ...options, database: memoryAdapter(db) });

  const discovery = createMcpDiscoveryHandlers(signIn ? auth : null, signIn);
  const mcpApp = createMcpApp(
    authenticate ??
      createAuthenticateMcpCaller({
        apiToken: authenticateWithApiToken,
        mcpConnection: signIn
          ? createAuthenticateWithMcpConnection({
              verifyAccessToken: createMcpAccessTokenVerifier({
                auth: async () => auth,
                signIn,
              }),
              store: createInMemoryMcpConnectionStore(db),
            })
          : null,
      }),
    () => signIn,
  );

  /** Routes a request as the app does, by path. */
  async function appFetch(input: string | URL | Request, init?: RequestInit) {
    const request = new Request(input, init);
    const path = new URL(request.url).pathname;
    if (path.startsWith("/.well-known/oauth-protected-resource")) {
      return discovery.protectedResource(request);
    }
    if (path === "/.well-known/oauth-authorization-server/api/auth") {
      return discovery.authorizationServer(request);
    }
    if (path.startsWith("/api/auth/")) return auth.handler(request);
    if (path === "/api/mcp") return mcpApp.fetch(request);
    return new Response(null, { status: 404 });
  }

  return { auth, db, fetch: appFetch, signIn };
}

export type ScriptedMcpServer = ReturnType<typeof createScriptedMcpServer>;

/** Signs a User up, and answers the `Cookie` header of their session. */
export async function signUp(
  server: Pick<ScriptedMcpServer, "fetch">,
  { email = "alex@acme.test", name = "Alex Martin" } = {},
) {
  const response = await server.fetch(
    `${TEST_BASE_URL}/api/auth/sign-up/email`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: TEST_BASE_URL },
      body: JSON.stringify({ email, name, password: "a-long-password" }),
    },
  );
  if (!response.ok) throw new Error(`Sign-up answered ${response.status}`);
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

/**
 * The authorization request a client sends after discovery: PKCE `S256`, the
 * resource, and a loopback redirect, as Claude Code sends them.
 */
export function authorizationRequestUrl(params: Record<string, string> = {}) {
  const url = new URL(`${TEST_BASE_URL}/api/auth/oauth2/authorize`);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: CLAUDE_CODE_CLIENT_ID,
    redirect_uri: "http://localhost:5555/callback",
    scope: "feedbacks:read offline_access",
    code_challenge: "aHrCvJncYoCEOQmCWjTgDgS2m_LyOoCn1_ennIS2O3I",
    code_challenge_method: "S256",
    state: "state-1",
    resource: `${TEST_BASE_URL}/api/mcp`,
    ...params,
  }).toString();
  return url;
}

/** The `resource_metadata` a `WWW-Authenticate` challenge names. */
export function readResourceMetadataUrl(challenge: string | null) {
  return challenge?.match(/resource_metadata="([^"]+)"/)?.[1] ?? null;
}

/**
 * The address of an issuer's authorization server document (RFC 8414): the
 * well-known path goes between the origin and the issuer's own path.
 */
export function authorizationServerMetadataUrl(issuer: string) {
  const url = new URL(issuer);
  return `${url.origin}/.well-known/oauth-authorization-server${url.pathname.replace(/\/$/, "")}`;
}

/**
 * What an MCP client does first: call `/api/mcp` with no credential, follow
 * the challenge to the protected resource document, and from it to the
 * authorization server document.
 */
export async function discover(server: Pick<ScriptedMcpServer, "fetch">) {
  const challenge = await server.fetch(`${TEST_BASE_URL}/api/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {},
    }),
  });
  const resourceMetadataUrl = readResourceMetadataUrl(
    challenge.headers.get("WWW-Authenticate"),
  );
  if (!resourceMetadataUrl) return { challenge };

  const resourceMetadata = (await (
    await server.fetch(resourceMetadataUrl)
  ).json()) as {
    resource: string;
    authorization_servers: string[];
    scopes_supported?: string[];
  };
  const [issuer] = resourceMetadata.authorization_servers;
  if (!issuer) return { challenge, resourceMetadata };

  const authorizationServer = (await (
    await server.fetch(authorizationServerMetadataUrl(issuer))
  ).json()) as Record<string, unknown>;
  return { challenge, resourceMetadata, authorizationServer };
}

/** The S256 PKCE challenge of a verifier, for a second flow of its own. */
export function codeChallengeOf(codeVerifier: string) {
  return createHash("sha256").update(codeVerifier).digest("base64url");
}

/** The PKCE verifier of the challenge `authorizationRequestUrl` sends. */
const CODE_VERIFIER = "dBjftJeZ4CVP-mJ0kHVF6-PNMXHlF-K_kXm2ex0rRfw";

/**
 * Makes the User of `email` a Member of a new Organization with `role`, and
 * answers the Organization's id.
 */
export function addMembership(
  server: Pick<ScriptedMcpServer, "db">,
  {
    email = "alex@acme.test",
    role = "owner",
    organizationName = "Acme",
    organizationId = `org-${organizationName.toLowerCase()}`,
  }: {
    email?: string;
    role?: string;
    organizationName?: string;
    organizationId?: string;
  } = {},
) {
  const user = server.db.user?.find((row) => row.email === email);
  if (!user) throw new Error(`No User ${email}`);
  const now = new Date();
  server.db.organization?.push({
    id: organizationId,
    name: organizationName,
    slug: organizationName.toLowerCase(),
    createdAt: now,
  });
  server.db.member?.push({
    id: `member-${organizationId}-${String(user.id)}`,
    organizationId,
    userId: user.id,
    role,
    createdAt: now,
  });
  return organizationId;
}

/** Sends the browser to the authorization endpoint, and answers where it lands. */
export async function authorize(
  server: Pick<ScriptedMcpServer, "fetch">,
  cookie: string,
  params: Record<string, string> = {},
) {
  const response = await server.fetch(authorizationRequestUrl(params), {
    headers: { cookie },
    redirect: "manual",
  });
  return new URL(response.headers.get("Location") ?? "/", TEST_BASE_URL);
}

/**
 * What the consent page posts: the Member's answer, with the signed query of
 * the page it was shown on.
 */
export async function answerConsent(
  server: Pick<ScriptedMcpServer, "fetch">,
  cookie: string,
  consentPage: URL,
  answer: { accept: boolean; scope?: string },
) {
  return server.fetch(`${TEST_BASE_URL}/api/auth/oauth2/consent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: TEST_BASE_URL,
      cookie,
    },
    body: JSON.stringify({
      ...answer,
      oauth_query: consentPage.search.slice(1),
    }),
  });
}

/**
 * The `Cookie` header after a response: its `Set-Cookie` headers added or
 * replaced, and those that expire removed, as a browser keeps them.
 */
export function updateCookies(cookie: string, response: Response) {
  const jar = new Map(
    cookie
      .split("; ")
      .filter(Boolean)
      .map((pair) => [pair.split("=")[0] ?? "", pair] as const),
  );
  for (const header of response.headers.getSetCookie()) {
    const [pair = ""] = header.split(";");
    const name = pair.split("=")[0] ?? "";
    if (/max-age=0(;|$)/i.test(header)) jar.delete(name);
    else jar.set(name, pair);
  }
  return [...jar.values()].join("; ");
}

/**
 * What the Organization picker posts when a Member picks one: the
 * Organization, with the signed query of the page it was shown on.
 */
export async function pickOrganization(
  server: Pick<ScriptedMcpServer, "fetch">,
  cookie: string,
  pickerPage: URL,
  organizationId: string,
  { origin = TEST_BASE_URL }: { origin?: string } = {},
) {
  return server.fetch(`${TEST_BASE_URL}/api/auth/mcp/organization`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, cookie },
    body: JSON.stringify({
      organizationId,
      oauth_query: pickerPage.search.slice(1),
    }),
  });
}

/** What the picker does next: continue the flow, and answer where it goes. */
export async function continueAfterPicking(
  server: Pick<ScriptedMcpServer, "fetch">,
  cookie: string,
  pickerPage: URL,
) {
  const response = await server.fetch(
    `${TEST_BASE_URL}/api/auth/oauth2/continue`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: TEST_BASE_URL,
        cookie,
      },
      body: JSON.stringify({
        postLogin: true,
        oauth_query: pickerPage.search.slice(1),
      }),
    },
  );
  if (!response.ok) throw new Error(`Continue answered ${response.status}`);
  const { url } = (await response.json()) as { url: string };
  return new URL(url, TEST_BASE_URL);
}

/**
 * A Member of several Organizations through the picker to the consent page:
 * picks `organizationId`, continues, and answers the consent page with the
 * cookies the browser then holds.
 */
export async function pickAndContinue(
  server: Pick<ScriptedMcpServer, "fetch">,
  cookie: string,
  pickerPage: URL,
  organizationId: string,
) {
  const picked = await pickOrganization(
    server,
    cookie,
    pickerPage,
    organizationId,
  );
  if (!picked.ok) throw new Error(`Pick answered ${picked.status}`);
  const withChoice = updateCookies(cookie, picked);
  const consentPage = await continueAfterPicking(
    server,
    withChoice,
    pickerPage,
  );
  return { consentPage, cookie: withChoice };
}

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  scope: string;
  expires_in: number;
};

async function requestToken(
  server: Pick<ScriptedMcpServer, "fetch">,
  params: Record<string, string>,
) {
  return server.fetch(`${TEST_BASE_URL}/api/auth/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: CLAUDE_CODE_CLIENT_ID,
      resource: `${TEST_BASE_URL}/api/mcp`,
      ...params,
    }).toString(),
  });
}

/** Exchanges the code the client was sent back with for its tokens. */
export async function exchangeCode(
  server: Pick<ScriptedMcpServer, "fetch">,
  redirect: string,
  codeVerifier = CODE_VERIFIER,
) {
  const code = new URL(redirect).searchParams.get("code") ?? "";
  return requestToken(server, {
    grant_type: "authorization_code",
    code,
    code_verifier: codeVerifier,
    redirect_uri: "http://localhost:5555/callback",
  });
}

/** Trades a refresh token for new tokens. */
export async function refresh(
  server: Pick<ScriptedMcpServer, "fetch">,
  refreshToken: string,
) {
  return requestToken(server, {
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
}

/**
 * The whole sign-in of a signed-in Member: authorization, the Organization
 * picker for a Member of several, consent with `scope`, and the code exchange. Answers the token response.
 */
export async function connect(
  server: Pick<ScriptedMcpServer, "fetch">,
  cookie: string,
  {
    scope,
    requestedScope = "feedbacks:read comments:read projects:read reviewers:read offline_access",
    organizationId,
  }: {
    /** What the Member accepts; everything asked for when left out. */
    scope?: string;
    /** What the client asks for. */
    requestedScope?: string;
    /** What a Member of several Organizations picks. */
    organizationId?: string;
  } = {},
) {
  const firstPage = await authorize(server, cookie, {
    scope: requestedScope,
  });
  const picked =
    firstPage.pathname === "/mcp/organization" && organizationId
      ? await pickAndContinue(server, cookie, firstPage, organizationId)
      : { consentPage: firstPage, cookie };
  const { consentPage } = picked;
  const answer = await answerConsent(server, picked.cookie, consentPage, {
    accept: true,
    scope,
  });
  if (!answer.ok) throw new Error(`Consent answered ${answer.status}`);
  const { url } = (await answer.json()) as { url: string };
  const tokens = await exchangeCode(server, url);
  if (!tokens.ok) {
    throw new Error(`Token answered ${tokens.status} ${await tokens.text()}`);
  }
  return (await tokens.json()) as TokenResponse;
}

/** The claims of a JWT, unverified. */
export function readJwtClaims(token: string) {
  const [, payload = ""] = token.split(".");
  return JSON.parse(Buffer.from(payload, "base64url").toString()) as Record<
    string,
    unknown
  >;
}
