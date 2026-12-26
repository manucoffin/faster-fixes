/**
 * A real MCP client connected to `/api/mcp`, whose `fetch` is the app's: no
 * server, no network. Each test file mocks `@workspace/db` with the v2
 * doubles before importing it.
 *
 * Test-only module: nothing under `src/` imports it at runtime.
 */

import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";

import { readMcpSignInFromEnv } from "@/server/auth/mcp-sign-in";

import type { ApiCaller } from "../api-caller";
import {
  API_TOKEN,
  apiV2Prisma,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
} from "../api-v2-test-doubles";
import { createMcpApp } from "./create-mcp-app";
import { mcpApp } from "./mcp-app";

export const MCP_URL = "https://app.test/api/mcp";
export const MODERN_REVISION = "2026-07-28";

export type Era = "modern" | "legacy";

/** What the app answered, for the assertions on HTTP headers. */
export const responses: Response[] = [];

/**
 * The app that answers: the real one, which authenticates an API token, or,
 * given `caller`, one whose authentication step returns that caller, as an
 * MCP connection's would.
 */
function appFetchFor(caller: ApiCaller | undefined) {
  const app = caller
    ? createMcpApp(async () => caller, readMcpSignInFromEnv)
    : mcpApp;
  return async (input: string | URL | Request, init?: RequestInit) => {
    const response = await app.fetch(new Request(input, init));
    responses.push(response);
    return response;
  };
}

/**
 * A real MCP client whose `fetch` is the app's: no server, no network. With
 * `caller`, the request is authenticated as that caller whatever its token.
 */
export async function connect({
  token = API_TOKEN,
  era = "modern",
  defaultProject,
  caller,
}: {
  token?: string | null;
  era?: Era;
  defaultProject?: string;
  caller?: ApiCaller;
} = {}) {
  const client = new Client(
    { name: "mcp-test", version: "0.0.0" },
    era === "modern"
      ? { versionNegotiation: { mode: { pin: MODERN_REVISION } } }
      : {},
  );
  const url = new URL(MCP_URL);
  if (defaultProject) url.searchParams.set("project", defaultProject);
  const transport = new StreamableHTTPClientTransport(url, {
    fetch: appFetchFor(caller),
    requestInit: token
      ? { headers: { Authorization: `Bearer ${token}` } }
      : undefined,
  });
  await client.connect(transport);
  return { client, transport };
}

export function post(token: string | null, body: unknown = {}) {
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return mcpApp.fetch(
    new Request(MCP_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
}

export type ToolResult = Awaited<ReturnType<Client["callTool"]>>;

export function texts(result: ToolResult) {
  return (result.content as { type: string; text?: string }[])
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "");
}

export async function toolNames(client: Client) {
  return (await client.listTools()).tools.map(({ name }) => name);
}

export const MEMBER_USER_ID = "user_member";

/**
 * A Member of the test Organization as the caller of an MCP connection,
 * reaching every Project of `projectIds`, with `scopes`.
 */
export function memberCaller({
  scopes,
  organizationId = ORGANIZATION_ID,
  projectIds = [PROJECT_ID, OTHER_PROJECT_ID],
  clientName = "Claude Code",
}: {
  scopes: string[];
  organizationId?: string;
  projectIds?: string[];
  clientName?: string;
}): ApiCaller {
  return {
    organizationId,
    scopes,
    projects: projectIds.map((id) => ({ id, publicId: `proj_public_${id}` })),
    coveredProjectIds: null,
    actor: { kind: "user", userId: MEMBER_USER_ID, clientName },
  };
}

/** The User behind `MEMBER_USER_ID`. */
export const SAM = { name: "Sam Lee", email: "sam@example.test" };

/** Sam is a Member of the test Organization, holding `role`. */
export function seedMember(role: "owner" | "admin" | "member" = "member") {
  apiV2Prisma.member.findFirst.mockImplementation(
    async ({
      where,
    }: {
      where: {
        userId: string;
        organizationId: string;
        role?: { in: string[] };
      };
    }) =>
      where.userId === MEMBER_USER_ID &&
      where.organizationId === ORGANIZATION_ID &&
      (!where.role || where.role.in.includes(role))
        ? { id: "member_sam", role, user: SAM }
        : null,
  );
}

/** The Feedback ids a Markdown page names, in order. */
export function feedbackIdsOf(result: ToolResult) {
  return [...(texts(result)[0] ?? "").matchAll(/^# Feedback (\S+)$/gm)].map(
    ([, id]) => id,
  );
}

/** The ids a JSON page names, in order. */
export function jsonIdsOf(result: ToolResult) {
  return (JSON.parse(texts(result)[0] ?? "") as { id: string }[]).map(
    ({ id }) => id,
  );
}
