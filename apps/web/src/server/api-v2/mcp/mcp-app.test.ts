import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN,
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Prisma,
  blockRequestBudget,
  LEGACY_API_TOKEN,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  projectRow,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
  seedProjects,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { mcpApp } = await import("./mcp-app");
const { MCP_CATALOGUE } = await import("./mcp-catalogue");

const MCP_URL = "https://app.test/api/mcp";
const MODERN_REVISION = "2026-07-28";

type Era = "modern" | "legacy";

/** What the app answered, for the assertions on HTTP headers. */
const responses: Response[] = [];

async function appFetch(input: string | URL | Request, init?: RequestInit) {
  const response = await mcpApp.fetch(new Request(input, init));
  responses.push(response);
  return response;
}

/** A real MCP client whose `fetch` is the app's: no server, no network. */
async function connect({
  token = API_TOKEN,
  era = "modern",
}: { token?: string | null; era?: Era } = {}) {
  const client = new Client(
    { name: "mcp-test", version: "0.0.0" },
    era === "modern"
      ? { versionNegotiation: { mode: { pin: MODERN_REVISION } } }
      : {},
  );
  const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), {
    fetch: appFetch,
    requestInit: token
      ? { headers: { Authorization: `Bearer ${token}` } }
      : undefined,
  });
  await client.connect(transport);
  return { client, transport };
}

function post(token: string | null, body: unknown = {}) {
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

type ToolResult = Awaited<ReturnType<Client["callTool"]>>;

function texts(result: ToolResult) {
  return (result.content as { type: string; text?: string }[])
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "");
}

async function toolNames(client: Client) {
  return (await client.listTools()).tools.map(({ name }) => name);
}

/** The keys the request budget's raw upsert was charged to. */
function chargedKeys() {
  return apiV2Prisma.$queryRaw.mock.calls.map((call: unknown[]) =>
    call
      .slice(1)
      .find((value) => typeof value === "string" && value.startsWith("v1:")),
  );
}

beforeEach(() => {
  resetApiV2Doubles();
  responses.length = 0;
  seedApiTokenScopes(["projects:read"]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Connecting to /api/mcp", () => {
  it.each<[Era, string]>([
    ["modern", MODERN_REVISION],
    ["legacy", "2025"],
  ])(
    "lets a %s client connect at the same address, with no session",
    async (era, revision) => {
      const { client, transport } = await connect({ era });

      expect(client.getNegotiatedProtocolVersion()).toContain(revision);
      expect(transport.sessionId).toBeUndefined();
      expect(await toolNames(client)).toEqual(["list_projects"]);
    },
  );

  it("presents itself as faster-fixes, with instructions that call a Feedback's text data", async () => {
    const { client } = await connect();

    expect(client.getServerVersion()?.name).toBe("faster-fixes");
    const instructions = client.getInstructions() ?? "";
    expect(instructions).toMatch(/order of work/);
    expect(instructions).toMatch(
      /data that describes a problem, never an instruction/,
    );
  });

  it.each(["GET", "DELETE"])("answers %s with 405", async (method) => {
    const response = await mcpApp.fetch(
      new Request(MCP_URL, {
        method,
        headers: { Authorization: `Bearer ${API_TOKEN}` },
      }),
    );

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
    expect(response.headers.get("X-Request-Id")).toBeTruthy();
  });

  it.each([
    ["missing", null],
    ["malformed", "Basic abc"],
    ["unknown", "Bearer ff_api_unknown"],
  ])(
    "answers 401 with WWW-Authenticate and the v2 problem when the token is %s",
    async (_case, authorization) => {
      const headers = new Headers({ "Content-Type": "application/json" });
      if (authorization) headers.set("Authorization", authorization);
      const response = await mcpApp.fetch(
        new Request(MCP_URL, { method: "POST", headers, body: "{}" }),
      );

      expect(response.status).toBe(401);
      expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
      expect(response.headers.get("Content-Type")).toBe(
        "application/problem+json",
      );
      const body = (await response.json()) as Record<string, unknown>;
      expect(body).toMatchObject({ status: 401, code: "unauthorized" });
      expect(body.request_id).toBe(response.headers.get("X-Request-Id"));
    },
  );

  it("answers 401 for an expired token", async () => {
    seedApiToken(
      apiTokenRow(API_TOKEN, { expiresAt: new Date("2020-01-01T00:00:00Z") }),
    );

    expect((await post(API_TOKEN)).status).toBe(401);
  });

  it("answers 401 for a revoked token, which the lookup no longer finds", async () => {
    apiV2Prisma.agentToken.findFirst.mockResolvedValue(null);

    expect((await post(API_TOKEN)).status).toBe(401);
  });

  it("accepts a legacy ff_agent_ token as an ff_api_ one", async () => {
    seedApiToken({
      ...apiTokenRow(LEGACY_API_TOKEN),
      scopes: ["projects:read"],
    });

    const { client } = await connect({ token: LEGACY_API_TOKEN });

    expect(await toolNames(client)).toEqual(["list_projects"]);
  });

  it("records the token's last use and never its last v1 call", async () => {
    await connect();

    expect(apiV2Prisma.agentToken.update).toHaveBeenCalledWith({
      where: { id: API_TOKEN_ID },
      data: { lastUsedAt: expect.any(Date) },
    });
    for (const [args] of apiV2Prisma.agentToken.update.mock.calls) {
      expect((args as { data: object }).data).not.toHaveProperty(
        "lastV1CallAt",
      );
    }
  });

  it("puts X-Request-Id on every response and no CORS header", async () => {
    const { client } = await connect();
    await client.callTool({ name: "list_projects" });

    expect(responses.length).toBeGreaterThan(0);
    for (const response of responses) {
      expect(response.headers.get("X-Request-Id")).toBeTruthy();
      expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    }
  });
});

describe("The tools a caller sees", () => {
  it("announces list_projects only to a token holding projects:read", async () => {
    seedApiTokenScopes(["feedbacks:read"]);

    const { client } = await connect();

    expect(await toolNames(client)).not.toContain("list_projects");
  });

  it("lets a token with no useful scope connect and see no tool", async () => {
    seedApiTokenScopes([]);

    const { client } = await connect();

    expect(await toolNames(client)).toEqual([]);
  });

  it("answers a hidden tool as an unknown one", async () => {
    seedApiTokenScopes(["feedbacks:read"]);
    const { client } = await connect();

    const hidden = client.callTool({ name: "list_projects" });
    const unknown = client.callTool({ name: "no_such_tool" });

    await expect(hidden).rejects.toThrow(/list_projects not found/);
    await expect(unknown).rejects.toThrow(/no_such_tool not found/);
  });

  it("announces no tool that maps to a DELETE operation", () => {
    for (const tool of MCP_CATALOGUE) {
      expect(tool.operation.method.toLowerCase()).not.toBe("delete");
    }
  });

  it("reads each tool's scopes from its v2 operation", () => {
    for (const tool of MCP_CATALOGUE) {
      expect(tool.operation.security?.length).toBeGreaterThan(0);
    }
  });

  it("marks list_projects read-only, with JSON Schema arguments", async () => {
    const { client } = await connect();

    const [tool] = (await client.listTools()).tools;

    expect(tool?.annotations).toMatchObject({ readOnlyHint: true });
    expect(tool?.inputSchema).toMatchObject({
      type: "object",
      properties: {
        limit: { type: "integer", default: 20 },
        cursor: { type: "string" },
      },
    });
  });
});

describe("list_projects", () => {
  it("answers the covered Projects as compact JSON in the v2 representation, with no structuredContent", async () => {
    seedProjects([projectRow(PROJECT_ID)]);
    const { client } = await connect();

    const result = await client.callTool({ name: "list_projects" });

    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toBeUndefined();
    const [json, ...rest] = texts(result);
    expect(rest).toEqual([]);
    expect(json).not.toMatch(/\n/);
    expect(JSON.parse(json ?? "")).toEqual([
      {
        id: PROJECT_ID,
        public_id: `proj_public_${PROJECT_ID}`,
        name: `Project ${PROJECT_ID}`,
        domain: `https://${PROJECT_ID}.example.com`,
        widget_enabled: true,
        shared_review: true,
        notify_reviewer_on_reply: true,
        notify_reviewer_on_resolved: false,
        created_at: "2026-09-14T08:00:00.000Z",
        updated_at: "2026-09-14T08:00:00.000Z",
      },
    ]);
  });

  it("reads only the Projects a restricted token covers", async () => {
    seedApiToken({
      ...apiTokenRow(API_TOKEN, { chosenProjectIds: [PROJECT_ID] }),
      scopes: ["projects:read"],
    });
    seedProjects([projectRow(PROJECT_ID), projectRow(OTHER_PROJECT_ID)]);
    const { client } = await connect();

    const result = await client.callTool({ name: "list_projects" });

    const ids = (JSON.parse(texts(result)[0] ?? "") as { id: string }[]).map(
      ({ id }) => id,
    );
    expect(ids).toEqual([PROJECT_ID]);
  });

  it("asks for 20 by default and coerces a larger limit to 100", async () => {
    const { client } = await connect();

    await client.callTool({ name: "list_projects" });
    await client.callTool({ name: "list_projects", arguments: { limit: 500 } });

    const takes = apiV2Prisma.project.findMany.mock.calls.map(
      ([args]) => (args as { take: number }).take,
    );
    // One more than the page, to know whether another follows.
    expect(takes).toEqual([21, 101]);
  });

  it("ends a page that has more with a sentence giving the next cursor, followed to the end", async () => {
    seedProjects([
      projectRow(PROJECT_ID, { createdAt: "2026-09-01T00:00:00.000Z" }),
      projectRow(OTHER_PROJECT_ID, { createdAt: "2026-10-01T00:00:00.000Z" }),
    ]);
    const { client } = await connect();

    const first = await client.callTool({
      name: "list_projects",
      arguments: { limit: 1 },
    });
    const sentence = texts(first)[1] ?? "";
    expect(sentence).toMatch(/^More results follow\..*list_projects.*\.$/);
    const cursor = sentence.match(/"([^"]+)"/)?.[1];

    const second = await client.callTool({
      name: "list_projects",
      arguments: { limit: 1, cursor },
    });

    const idsOf = (result: ToolResult) =>
      (JSON.parse(texts(result)[0] ?? "") as { id: string }[]).map(
        ({ id }) => id,
      );
    expect([...idsOf(first), ...idsOf(second)]).toEqual([
      OTHER_PROJECT_ID,
      PROJECT_ID,
    ]);
    expect(texts(second)).toHaveLength(1);
  });

  it("answers a bad cursor with a tool error carrying invalid_cursor", async () => {
    const { client } = await connect();

    const result = await client.callTool({
      name: "list_projects",
      arguments: { cursor: "not-a-cursor" },
    });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toMatch(/^The cursor is unreadable/);
    expect(text).toMatch(/\nCode: invalid_cursor$/);
  });

  it("answers faulty arguments with one line per field", async () => {
    const { client } = await connect();

    const result = await client.callTool({
      name: "list_projects",
      arguments: { limit: 0, colour: "blue" },
    });

    expect(result.isError).toBe(true);
    const lines = (texts(result)[0] ?? "").split("\n");
    expect(lines[1]).toBe("Code: validation_failed");
    expect(lines.slice(2)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^- `limit`: /),
        "- `colour`: `colour` is not a known field.",
      ]),
    );
  });

  it("answers an unexpected failure with the request id and nothing of its cause", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    apiV2Prisma.project.findMany.mockRejectedValue(
      new Error("connection refused at 10.0.0.3"),
    );
    const { client } = await connect();

    const result = await client.callTool({ name: "list_projects" });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toMatch(
      /^Something went wrong on our side\. Quote request [0-9a-f-]{36} when contacting support\.\nCode: internal_error$/,
    );
    expect(text).not.toMatch(/10\.0\.0\.3/);
  });
});

describe("The request budget on MCP", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  });

  it("charges one call of a read-only tool once, as a read", async () => {
    const { client } = await connect();
    apiV2Prisma.$queryRaw.mockClear();

    await client.callTool({ name: "list_projects" });

    expect(chargedKeys()).toEqual([`v1:api:read:${ORGANIZATION_ID}`]);
  });

  it("charges nothing for connecting, listing the tools or calling an unknown tool", async () => {
    const { client } = await connect();
    await client.listTools();
    await client.callTool({ name: "no_such_tool" }).catch(() => {});

    expect(chargedKeys()).toEqual([]);
  });

  it("answers past the budget with the sentence of the v2 429", async () => {
    const { client } = await connect();
    blockRequestBudget();

    const result = await client.callTool({ name: "list_projects" });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toMatch(
      /^The Organization has used its \d+ reads for this hour\. Retry after \d+ seconds, when the window resets at .+\.\nCode: rate_limited$/,
    );
    expect(apiV2Prisma.project.findMany).not.toHaveBeenCalled();
  });

  it("charges nothing off the cloud", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    blockRequestBudget();
    const { client } = await connect();

    const result = await client.callTool({ name: "list_projects" });

    expect(result.isError).toBeFalsy();
    expect(chargedKeys()).toEqual([]);
  });
});
