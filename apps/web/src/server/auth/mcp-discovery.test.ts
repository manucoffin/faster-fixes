import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2/api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const {
  createScriptedMcpServer,
  discover,
  readResourceMetadataUrl,
  TEST_BASE_URL,
} = await import("./scripted-mcp-client");
const { MCP_CONNECTION_SCOPES } = await import("./mcp-permission-groups");

const RESOURCE = `${TEST_BASE_URL}/api/mcp`;
const RESOURCE_METADATA_URL = `${TEST_BASE_URL}/.well-known/oauth-protected-resource/api/mcp`;

describe("A client discovers that it can sign in", () => {
  it("goes from the challenge of /api/mcp to the two documents", async () => {
    const server = createScriptedMcpServer();

    const { challenge, resourceMetadata, authorizationServer } =
      await discover(server);

    expect(challenge.status).toBe(401);
    expect(challenge.headers.get("WWW-Authenticate")).toBe(
      `Bearer resource_metadata="${RESOURCE_METADATA_URL}"`,
    );
    expect(resourceMetadata).toMatchObject({
      resource: RESOURCE,
      authorization_servers: [`${TEST_BASE_URL}/api/auth`],
      bearer_methods_supported: ["header"],
    });
    expect(authorizationServer).toMatchObject({
      issuer: `${TEST_BASE_URL}/api/auth`,
      authorization_endpoint: `${TEST_BASE_URL}/api/auth/oauth2/authorize`,
      token_endpoint: `${TEST_BASE_URL}/api/auth/oauth2/token`,
      client_id_metadata_document_supported: true,
      code_challenge_methods_supported: ["S256"],
    });
  });

  it("advertises the scopes of an MCP connection and offline_access, and no registration endpoint", async () => {
    const { resourceMetadata, authorizationServer } = await discover(
      createScriptedMcpServer(),
    );

    const resourceScopes = resourceMetadata?.scopes_supported ?? [];
    expect([...resourceScopes].sort()).toEqual(
      [...MCP_CONNECTION_SCOPES].sort(),
    );
    expect(authorizationServer?.scopes_supported).toContain("offline_access");
    expect(authorizationServer).not.toHaveProperty("registration_endpoint");
  });

  it("serves the protected resource document at its root alias too", async () => {
    const server = createScriptedMcpServer();

    const response = await server.fetch(
      `${TEST_BASE_URL}/.well-known/oauth-protected-resource`,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ resource: RESOURCE });
  });

  it.each([
    ["no credential", null],
    ["a credential that is not a bearer token", "Basic abc"],
  ])("challenges a request with %s", async (_case, authorization) => {
    const server = createScriptedMcpServer();
    const headers = new Headers({ "Content-Type": "application/json" });
    if (authorization) headers.set("Authorization", authorization);

    const response = await server.fetch(RESOURCE, {
      method: "POST",
      headers,
      body: "{}",
    });

    expect(response.status).toBe(401);
    expect(
      readResourceMetadataUrl(response.headers.get("WWW-Authenticate")),
    ).toBe(RESOURCE_METADATA_URL);
    expect(response.headers.get("Content-Type")).toBe(
      "application/problem+json",
    );
    expect(await response.json()).toMatchObject({
      status: 401,
      code: "unauthorized",
    });
  });

  it("challenges an access token it cannot accept with invalid_token", async () => {
    const server = createScriptedMcpServer();

    const response = await server.fetch(RESOURCE, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer eyJhbGciOiJFZERTQSJ9.e30.c2ln",
      },
      body: "{}",
    });

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe(
      `Bearer error="invalid_token", resource_metadata="${RESOURCE_METADATA_URL}"`,
    );
  });

  it("answers an unknown ff_ token with the plain 401 of today, and no sign-in", async () => {
    const server = createScriptedMcpServer();

    const response = await server.fetch(RESOURCE, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer ff_unknown_abc",
      },
      body: "{}",
    });

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
    expect(await response.json()).toMatchObject({ code: "unauthorized" });
  });

  it("offers sign-in on localhost over plain HTTP", async () => {
    const server = createScriptedMcpServer({
      baseUrl: "http://localhost:3000",
    });

    const response = await server.fetch(
      "http://localhost:3000/.well-known/oauth-protected-resource/api/mcp",
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      resource: "http://localhost:3000/api/mcp",
    });
  });
});

describe("On plain HTTP outside localhost", () => {
  const BASE_URL = "http://faster-fixes.internal";

  it("answers 404 for the documents", async () => {
    const server = createScriptedMcpServer({ baseUrl: BASE_URL });

    for (const path of [
      "/.well-known/oauth-protected-resource/api/mcp",
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-authorization-server/api/auth",
    ]) {
      expect((await server.fetch(`${BASE_URL}${path}`)).status).toBe(404);
    }
  });

  it("answers a request with no credential with the plain 401 of today", async () => {
    const server = createScriptedMcpServer({ baseUrl: BASE_URL });

    const response = await server.fetch(`${BASE_URL}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
  });
});

describe("The MCP resource", () => {
  it("is stored with offline_access among its allowed scopes", async () => {
    const server = createScriptedMcpServer();
    await discover(server);

    const [resource] = server.db.oauthResource ?? [];
    expect(resource).toMatchObject({ identifier: RESOURCE });
    expect(resource?.allowedScopes).toContain("offline_access");
  });

  it("follows the configuration when a row from an earlier one is stored", async () => {
    const server = createScriptedMcpServer({
      database: {
        oauthResource: [
          {
            id: "resource-1",
            identifier: RESOURCE,
            name: "Earlier name",
            allowedScopes: ["feedbacks:read"],
          },
        ],
      },
    });
    await discover(server);

    const [resource] = server.db.oauthResource ?? [];
    expect(resource?.name).not.toBe("Earlier name");
    expect(resource?.allowedScopes).toContain("offline_access");
    expect(resource?.allowedScopes).toContain("reviewers:write");
  });
});
