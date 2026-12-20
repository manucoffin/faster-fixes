import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN,
  apiV2Prisma,
  apiV2Request,
  ORGANIZATION_ID,
  PROJECT_ID,
  projectRow,
  resetApiV2Doubles,
  seedApiTokenScopes,
  seedProjects,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const {
  addMembership,
  CLAUDE_CODE_CLIENT_ID,
  connect,
  createScriptedMcpServer,
  discover,
  refresh,
  signUp,
  TEST_BASE_URL,
} = await import("@/server/auth/scripted-mcp-client");
const { createMcpAccessTokenVerifier } =
  await import("@/server/auth/mcp-access-token");
const { findPermissionGroupOfTool, MCP_PERMISSION_GROUPS } =
  await import("@/server/auth/mcp-permission-groups");
const { createAuthenticateWithMcpConnection } =
  await import("./authenticate-mcp-caller");
const { apiV2App } = await import("../app");
const { createInMemoryMcpConnectionStore } =
  await import("./in-memory-mcp-connection-store");
const { MCP_CATALOGUE } = await import("./mcp-catalogue");

type ScriptedMcpServer = ReturnType<typeof createScriptedMcpServer>;

const MCP_ENDPOINT = `${TEST_BASE_URL}/api/mcp`;
const ALL_SCOPES = MCP_PERMISSION_GROUPS.flatMap((group) => group.scopes);
const REQUEST_EVERYTHING = [...ALL_SCOPES, "offline_access"].join(" ");

const groupOf = (toolName: string) => {
  const tool = MCP_CATALOGUE.find(({ name }) => name === toolName);
  return tool ? findPermissionGroupOfTool(tool)?.id : undefined;
};
const MANAGE_TOOLS = MCP_CATALOGUE.map(({ name }) => name).filter(
  (name) => groupOf(name) === "manage",
);

beforeEach(() => {
  resetApiV2Doubles();
  seedProjects([projectRow(PROJECT_ID)]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

/** A signed-in Member of the Organization with one Project, as `role`. */
async function memberOfAcme(role = "owner") {
  const server = createScriptedMcpServer();
  const cookie = await signUp(server);
  addMembership(server, { role, organizationId: ORGANIZATION_ID });
  server.db.project = [
    {
      id: PROJECT_ID,
      publicId: `proj_public_${PROJECT_ID}`,
      organizationId: ORGANIZATION_ID,
    },
  ];
  return { server, cookie };
}

/**
 * Connects the Member's client with every group checked, or `scope`, to the
 * Organization picked when they have several.
 */
async function connectClaudeCode(
  server: ScriptedMcpServer,
  cookie: string,
  scope = REQUEST_EVERYTHING,
  organizationId?: string,
) {
  return connect(server, cookie, {
    requestedScope: REQUEST_EVERYTHING,
    scope,
    organizationId,
  });
}

/** A real MCP client sending `token`, whose `fetch` is the scripted app's. */
async function mcpClient(server: ScriptedMcpServer, token: string) {
  const client = new Client({ name: "claude-code", version: "0.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(MCP_ENDPOINT), {
      fetch: server.fetch,
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

async function toolNamesFor(server: ScriptedMcpServer, token: string) {
  const client = await mcpClient(server, token);
  return (await client.listTools()).tools.map(({ name }) => name);
}

/** What `/api/mcp` answers a bare `initialize` sent with `token`. */
function initialize(server: ScriptedMcpServer, token: string) {
  return server.fetch(MCP_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "probe", version: "0.0.0" },
      },
    }),
  });
}

function setRole(server: ScriptedMcpServer, role: string) {
  for (const member of server.db.member ?? []) member.role = role;
}

describe("A client calls tools through an MCP connection", () => {
  it("goes from the challenge to a tool call", async () => {
    const { server, cookie } = await memberOfAcme();

    const { challenge, authorizationServer } = await discover(server);
    expect(challenge.status).toBe(401);
    expect(authorizationServer).toMatchObject({
      client_id_metadata_document_supported: true,
    });

    const tokens = await connectClaudeCode(server, cookie);
    const client = await mcpClient(server, tokens.access_token);
    const result = await client.callTool({ name: "list_projects" });

    expect(result.isError).toBeFalsy();
    expect(JSON.stringify(result.content)).toContain(
      `proj_public_${PROJECT_ID}`,
    );
  });

  it("acts as the Member, with the client's name, on every Project of the Organization", async () => {
    const { server, cookie } = await memberOfAcme();
    const tokens = await connectClaudeCode(server, cookie);
    const authenticate = createAuthenticateWithMcpConnection({
      verifyAccessToken: createMcpAccessTokenVerifier({
        auth: async () => server.auth,
        signIn: server.signIn!,
      }),
      store: createInMemoryMcpConnectionStore(server.db),
    });

    const caller = await authenticate(
      new Request(MCP_ENDPOINT, {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      }),
    );

    const [user] = server.db.user ?? [];
    expect(caller).toEqual({
      organizationId: ORGANIZATION_ID,
      scopes: expect.arrayContaining(ALL_SCOPES) as unknown,
      projects: [{ id: PROJECT_ID, publicId: `proj_public_${PROJECT_ID}` }],
      coveredProjectIds: null,
      actor: { kind: "user", userId: user?.id, clientName: "Claude Code" },
    });
  });

  it("announces every tool to an owner who checked every group", async () => {
    const { server, cookie } = await memberOfAcme("owner");
    const tokens = await connectClaudeCode(server, cookie);

    expect((await toolNamesFor(server, tokens.access_token)).sort()).toEqual(
      MCP_CATALOGUE.map(({ name }) => name)
        .filter((name) => name !== "update_feedback_status")
        .sort(),
    );
  });

  it("announces only the tools of the checked groups", async () => {
    const { server, cookie } = await memberOfAcme("owner");
    const tokens = await connectClaudeCode(
      server,
      cookie,
      "feedbacks:read comments:read projects:read reviewers:read offline_access",
    );

    const names = await toolNamesFor(server, tokens.access_token);

    expect(names).toContain("list_projects");
    expect(names.map(groupOf)).toEqual(names.map(() => "read"));
  });

  it("never announces a manage tool to a member, and answers it as an unknown tool", async () => {
    const { server, cookie } = await memberOfAcme("member");
    const tokens = await connectClaudeCode(
      server,
      cookie,
      [
        "feedbacks:read comments:read projects:read reviewers:read",
        "feedbacks:write comments:write comments:reply offline_access",
      ].join(" "),
    );

    const client = await mcpClient(server, tokens.access_token);
    const names = (await client.listTools()).tools.map(({ name }) => name);

    expect(MANAGE_TOOLS.length).toBeGreaterThan(0);
    expect(names.filter((name) => MANAGE_TOOLS.includes(name))).toEqual([]);
    await expect(
      client.callTool({ name: MANAGE_TOOLS[0] ?? "" }),
    ).rejects.toThrow(/not found/);
  });

  it("records the last use on the connection", async () => {
    const { server, cookie } = await memberOfAcme();
    const tokens = await connectClaudeCode(server, cookie);

    await toolNamesFor(server, tokens.access_token);
    await vi.waitFor(() =>
      expect(server.db.oauthConsent?.[0]?.lastUsedAt).toBeInstanceOf(Date),
    );
  });

  it("charges one tool call once on the Organization's budget", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    const { server, cookie } = await memberOfAcme();
    const tokens = await connectClaudeCode(server, cookie);
    const client = await mcpClient(server, tokens.access_token);
    apiV2Prisma.$queryRaw.mockClear();

    await client.callTool({ name: "list_projects" });

    const keys = apiV2Prisma.$queryRaw.mock.calls.map((call: unknown[]) =>
      call
        .slice(1)
        .find((value) => typeof value === "string" && value.startsWith("v1:")),
    );
    expect(keys).toEqual([`v1:api:read:${ORGANIZATION_ID}`]);
  });
});

describe("The MCP connection is read at each call", () => {
  it("takes the manage tools away at the next call after a demotion, with the same token", async () => {
    const { server, cookie } = await memberOfAcme("admin");
    const tokens = await connectClaudeCode(server, cookie);
    expect(await toolNamesFor(server, tokens.access_token)).toEqual(
      expect.arrayContaining(MANAGE_TOOLS),
    );

    setRole(server, "member");

    const names = await toolNamesFor(server, tokens.access_token);
    expect(names).toContain("list_projects");
    expect(names.filter((name) => MANAGE_TOOLS.includes(name))).toEqual([]);
  });

  it("refuses the next call, and the refresh, after a removal from the Organization", async () => {
    const { server, cookie } = await memberOfAcme();
    const tokens = await connectClaudeCode(server, cookie);

    server.db.member = [];

    const response = await initialize(server, tokens.access_token);
    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toMatch(
      /error="invalid_token"/,
    );
    const refused = await refresh(server, tokens.refresh_token);
    expect(refused.ok).toBe(false);
  });

  it("refuses the next call of a banned User, and lets it through once the ban has ended", async () => {
    const { server, cookie } = await memberOfAcme();
    const tokens = await connectClaudeCode(server, cookie);
    const [user] = server.db.user ?? [];
    if (!user) throw new Error("No User");

    user.banned = true;
    expect((await initialize(server, tokens.access_token)).status).toBe(401);

    user.banExpires = new Date(Date.now() - 1000);
    expect((await initialize(server, tokens.access_token)).status).toBe(200);
  });

  it("applies permissions changed on the consent to a token already issued", async () => {
    const { server, cookie } = await memberOfAcme();
    const tokens = await connectClaudeCode(
      server,
      cookie,
      "feedbacks:read comments:read projects:read reviewers:read offline_access",
    );
    expect(
      (await toolNamesFor(server, tokens.access_token)).map(groupOf),
    ).not.toContain("manage");

    const [consent] = server.db.oauthConsent ?? [];
    if (!consent) throw new Error("No consent");
    consent.scopes = [...ALL_SCOPES, "offline_access"];

    expect(await toolNamesFor(server, tokens.access_token)).toEqual(
      expect.arrayContaining(MANAGE_TOOLS),
    );

    consent.scopes = ["projects:read", "offline_access"];
    expect(await toolNamesFor(server, tokens.access_token)).toEqual([
      "list_projects",
    ]);
  });
});

describe("The credential decides the path", () => {
  it("keeps the API token path unchanged", async () => {
    const { server } = await memberOfAcme();
    seedApiTokenScopes(["projects:read"]);

    expect(await toolNamesFor(server, API_TOKEN)).toEqual(["list_projects"]);
  });

  it.each([
    ["an unknown ff_api_ token", "ff_api_unknown"],
    ["another ff_ token", "ff_other_token"],
  ])("answers %s with a plain 401", async (_case, token) => {
    const { server } = await memberOfAcme();

    const response = await initialize(server, token);

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
  });

  it("answers an access token of another server with invalid_token", async () => {
    const { server, cookie } = await memberOfAcme();
    const tokens = await connectClaudeCode(server, cookie);
    const other = createScriptedMcpServer();

    const response = await initialize(other, tokens.access_token);

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toMatch(
      /error="invalid_token"/,
    );
  });

  it("is refused by REST v2", async () => {
    const { server, cookie } = await memberOfAcme();
    const tokens = await connectClaudeCode(server, cookie);

    const response = await apiV2App.fetch(
      apiV2Request("/organization", { token: tokens.access_token }),
    );

    expect(response.status).toBe(401);
  });
});

describe("A client connected to two Organizations", () => {
  it("works in both, each connection in its own Organization", async () => {
    const { server, cookie } = await memberOfAcme();
    const globex = addMembership(server, { organizationName: "Globex" });

    const inAcme = await connectClaudeCode(
      server,
      cookie,
      undefined,
      ORGANIZATION_ID,
    );
    const inGlobex = await connectClaudeCode(server, cookie, undefined, globex);

    expect(
      (server.db.oauthConsent ?? []).map((row) => row.referenceId).sort(),
    ).toEqual([ORGANIZATION_ID, globex].sort());
    for (const tokens of [inAcme, inGlobex]) {
      expect((await initialize(server, tokens.access_token)).status).toBe(200);
    }
  });
});

describe("A client connected again", () => {
  const READ = "feedbacks:read comments:read projects:read reviewers:read";

  it("keeps one MCP connection, and both machines keep refreshing", async () => {
    const { server, cookie } = await memberOfAcme();
    const first = await connectClaudeCode(server, cookie);
    const second = await connectClaudeCode(server, cookie);

    expect(server.db.oauthConsent).toHaveLength(1);
    for (const tokens of [first, second]) {
      const refreshed = await refresh(server, tokens.refresh_token);
      expect(refreshed.status).toBe(200);
    }
  });

  it("takes the tools away from the first machine at its next call when the second narrows, with its token unchanged", async () => {
    const { server, cookie } = await memberOfAcme();
    const first = await connectClaudeCode(server, cookie);
    expect(await toolNamesFor(server, first.access_token)).toEqual(
      expect.arrayContaining(MANAGE_TOOLS),
    );

    await connectClaudeCode(server, cookie, `${READ} offline_access`);

    const names = await toolNamesFor(server, first.access_token);
    expect(names).toContain("list_projects");
    expect(names.map(groupOf)).toEqual(names.map(() => "read"));
  });

  it("keeps the first machine's token working when the second connects later", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
      const { server, cookie } = await memberOfAcme();
      const first = await connectClaudeCode(server, cookie);

      vi.setSystemTime(new Date("2026-12-01T10:10:00Z"));
      await connectClaudeCode(server, cookie);

      expect((await initialize(server, first.access_token)).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it("gives the tools to the first machine at its next call when the second widens", async () => {
    const { server, cookie } = await memberOfAcme();
    const first = await connectClaudeCode(
      server,
      cookie,
      `${READ} offline_access`,
    );
    expect(
      (await toolNamesFor(server, first.access_token)).map(groupOf),
    ).not.toContain("manage");

    await connectClaudeCode(server, cookie);

    expect(await toolNamesFor(server, first.access_token)).toEqual(
      expect.arrayContaining(MANAGE_TOOLS),
    );
  });
});

describe("An MCP connection ended from the dashboard", () => {
  /** What "End connection" does, through the store it writes with. */
  async function endConnection(server: ScriptedMcpServer, userId: unknown) {
    await createInMemoryMcpConnectionStore(server.db).endConnection({
      userId: String(userId),
      clientId: CLAUDE_CODE_CLIENT_ID,
      organizationId: ORGANIZATION_ID,
    });
  }

  function userIdOf(server: ScriptedMcpServer) {
    const [user] = server.db.user ?? [];
    if (!user) throw new Error("No User");
    return user.id;
  }

  it("refuses the next call and the refresh, on every machine", async () => {
    const { server, cookie } = await memberOfAcme();
    const first = await connectClaudeCode(server, cookie);
    const second = await connectClaudeCode(server, cookie);

    await endConnection(server, userIdOf(server));

    for (const tokens of [first, second]) {
      const response = await initialize(server, tokens.access_token);
      expect(response.status).toBe(401);
      expect(response.headers.get("WWW-Authenticate")).toMatch(
        /error="invalid_token"/,
      );
      expect((await refresh(server, tokens.refresh_token)).ok).toBe(false);
    }
  });

  it("makes the next sign-in a first connection", async () => {
    const { server, cookie } = await memberOfAcme();
    await connectClaudeCode(server, cookie);
    const [ended] = server.db.oauthConsent ?? [];

    await endConnection(server, userIdOf(server));
    expect(server.db.oauthConsent).toEqual([]);
    expect(server.db.oauthRefreshToken).toEqual([]);

    const tokens = await connectClaudeCode(
      server,
      cookie,
      "projects:read offline_access",
    );

    const [connection] = server.db.oauthConsent ?? [];
    expect(connection?.id).not.toBe(ended?.id);
    expect(await toolNamesFor(server, tokens.access_token)).toEqual([
      "list_projects",
    ]);
  });

  it("keeps refusing the tokens of an ended connection once the client signs in again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
      const { server, cookie } = await memberOfAcme();
      const lost = await connectClaudeCode(server, cookie);

      vi.setSystemTime(new Date("2026-12-01T10:05:00Z"));
      await endConnection(server, userIdOf(server));
      vi.setSystemTime(new Date("2026-12-01T10:10:00Z"));
      const current = await connectClaudeCode(server, cookie);

      const response = await initialize(server, lost.access_token);
      expect(response.status).toBe(401);
      expect(response.headers.get("WWW-Authenticate")).toMatch(
        /error="invalid_token"/,
      );
      expect((await initialize(server, current.access_token)).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves the same client connected to another Organization", async () => {
    const { server, cookie } = await memberOfAcme();
    const globex = addMembership(server, { organizationName: "Globex" });
    await connectClaudeCode(server, cookie, undefined, ORGANIZATION_ID);
    const elsewhere = await connectClaudeCode(
      server,
      cookie,
      undefined,
      globex,
    );

    await endConnection(server, userIdOf(server));

    expect(
      (server.db.oauthConsent ?? []).map((row) => row.referenceId),
    ).toEqual([globex]);
    expect((await initialize(server, elsewhere.access_token)).status).toBe(200);
  });
});
