import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../../api-v2/api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const {
  authorizationRequestUrl,
  CLAUDE_CODE_CLIENT_ID,
  createScriptedMcpServer,
  signUp,
  TEST_BASE_URL,
} = await import("../scripted-mcp-client");

describe("A client registers by its Client ID Metadata Document", () => {
  it("is registered from the document its client_id names, and the signed-in User is sent to the consent page", async () => {
    const server = createScriptedMcpServer();
    const cookie = await signUp(server);

    const response = await server.fetch(authorizationRequestUrl(), {
      headers: { cookie },
      redirect: "manual",
    });

    expect(response.status).toBe(302);
    const location = new URL(
      response.headers.get("Location") ?? "",
      TEST_BASE_URL,
    );
    expect(location.pathname).toBe("/mcp/consent");
    expect(location.searchParams.get("client_id")).toBe(CLAUDE_CODE_CLIENT_ID);
    expect(server.db.oauthClient).toEqual([
      expect.objectContaining({
        clientId: CLAUDE_CODE_CLIENT_ID,
        clientDiscoveryId: "cimd",
        name: "Claude Code",
      }),
    ]);
  });

  it("registers no client whose document cannot be fetched", async () => {
    const server = createScriptedMcpServer({ clientDocuments: {} });
    const cookie = await signUp(server);

    const response = await server.fetch(authorizationRequestUrl(), {
      headers: { cookie },
      redirect: "manual",
    });

    expect(
      new URL(response.headers.get("Location") ?? "/", TEST_BASE_URL).pathname,
    ).not.toBe("/mcp/consent");
    expect(server.db.oauthClient).toEqual([]);
  });

  it("serves no registration endpoint", async () => {
    const server = createScriptedMcpServer();

    const response = await server.fetch(
      `${TEST_BASE_URL}/api/auth/oauth2/register`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_name: "Anyone",
          redirect_uris: ["http://localhost:5555/callback"],
          token_endpoint_auth_method: "none",
        }),
      },
    );

    expect(response.ok).toBe(false);
    expect(server.db.oauthClient).toEqual([]);
  });

  it("does not hand a session's JWT to the browser", async () => {
    const server = createScriptedMcpServer();
    const cookie = await signUp(server);

    const response = await server.fetch(`${TEST_BASE_URL}/api/auth/token`, {
      headers: { cookie },
    });

    expect(response.status).toBe(404);
  });
});
