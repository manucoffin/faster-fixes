import { createRoute, z } from "@hono/zod-openapi";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiV2Prisma,
  apiV2Request,
  LEGACY_API_TOKEN,
  apiTokenRow,
  seedApiToken,
  resetApiV2Doubles,
} from "./api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("./api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { createApiV2App } = await import("./create-api-v2-app");
const { NotFoundError } = await import("@/server/errors/domain-errors");

const NoteSchema = z
  .object({ title: z.string(), priority: z.number().int().optional() })
  .strict();

/**
 * The bare app with three probe routes: one taking a JSON body, one failing
 * with a domain error, one failing with a bug. The middlewares under test are
 * the real ones.
 */
function probeApp() {
  const app = createApiV2App();

  app.openapi(
    createRoute({
      method: "post",
      path: "/notes",
      request: {
        body: {
          required: true,
          content: { "application/json": { schema: NoteSchema } },
        },
      },
      responses: { 201: { description: "Created." } },
    }),
    (c) => c.json(c.req.valid("json"), 201),
  );
  app.openapi(
    createRoute({
      method: "get",
      path: "/notes/{id}",
      request: { params: z.object({ id: z.string() }) },
      responses: { 200: { description: "A note." } },
    }),
    () => {
      throw new NotFoundError("Note not found.");
    },
  );
  app.openapi(
    createRoute({
      method: "get",
      path: "/broken",
      responses: { 200: { description: "Never." } },
    }),
    () => {
      throw new Error("database password is hunter2");
    },
  );

  return app;
}

async function send(request: Request) {
  const response = await probeApp().fetch(request);
  const body = (await response.json()) as Record<string, unknown>;
  return { response, body };
}

beforeEach(() => {
  resetApiV2Doubles();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("problem responses", () => {
  it("answers an unknown route with a 404 problem, token or not", async () => {
    for (const token of [undefined, null]) {
      const { response, body } = await send(
        apiV2Request("/nothing-here", { token }),
      );

      expect(response.status).toBe(404);
      expect(response.headers.get("Content-Type")).toBe(
        "application/problem+json",
      );
      expect(body).toEqual({
        type: "about:blank",
        title: "Not Found",
        status: 404,
        detail: "No operation is served at this path.",
        code: "not_found",
        request_id: response.headers.get("X-Request-Id"),
      });
    }
  });

  it("answers a method the path does not serve with a 405 and Allow", async () => {
    const { response, body } = await send(
      apiV2Request("/notes", { method: "DELETE" }),
    );

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
    expect(body).toMatchObject({
      code: "method_not_allowed",
      status: 405,
      title: "Method Not Allowed",
    });
  });

  it("answers a body that is not JSON with a 415", async () => {
    const { response, body } = await send(
      apiV2Request("/notes", {
        method: "POST",
        rawBody: "title=Hello",
        contentType: "application/x-www-form-urlencoded",
      }),
    );

    expect(response.status).toBe(415);
    expect(body).toMatchObject({ code: "unsupported_media_type" });
  });

  it("answers unreadable JSON with a 400", async () => {
    const { response, body } = await send(
      apiV2Request("/notes", { method: "POST", rawBody: "{ not json" }),
    );

    expect(response.status).toBe(400);
    expect(body).toMatchObject({ code: "invalid_json" });
  });

  it("answers a failed validation with a 400 listing each faulty field", async () => {
    const { response, body } = await send(
      apiV2Request("/notes", {
        method: "POST",
        body: { priority: "high", colour: "red" },
      }),
    );

    expect(response.status).toBe(400);
    expect(body.code).toBe("validation_failed");
    expect(body.errors).toEqual(
      expect.arrayContaining([
        {
          pointer: "#/title",
          code: "required",
          detail: "This field is required.",
        },
        expect.objectContaining({
          pointer: "#/priority",
          code: "invalid_type",
        }),
        {
          pointer: "#/colour",
          code: "unknown_field",
          detail: "`colour` is not a known field.",
        },
      ]),
    );
    expect(body.errors).toHaveLength(3);
  });

  it("passes a valid body through to the route", async () => {
    const { response, body } = await send(
      apiV2Request("/notes", { method: "POST", body: { title: "Hello" } }),
    );

    expect(response.status).toBe(201);
    expect(body).toEqual({ title: "Hello" });
  });

  it("maps a domain error to its status and code", async () => {
    const { response, body } = await send(apiV2Request("/notes/abc"));

    expect(response.status).toBe(404);
    expect(body).toMatchObject({
      code: "not_found",
      detail: "Note not found.",
    });
  });

  it("answers an unexpected error with a 500 that hides its cause", async () => {
    const { response, body } = await send(apiV2Request("/broken"));

    expect(response.status).toBe(500);
    expect(body.code).toBe("internal_error");
    expect(JSON.stringify(body)).not.toContain("hunter2");
  });
});

describe("the request id", () => {
  it("is on a successful response and on an error, unique per request", async () => {
    const ok = await send(
      apiV2Request("/notes", { method: "POST", body: { title: "Hello" } }),
    );
    const failed = await send(apiV2Request("/notes/abc"));

    const okId = ok.response.headers.get("X-Request-Id");
    const failedId = failed.response.headers.get("X-Request-Id");
    expect(okId).toMatch(/^[0-9a-f-]{36}$/);
    expect(failedId).toMatch(/^[0-9a-f-]{36}$/);
    expect(okId).not.toBe(failedId);
    expect(failed.body.request_id).toBe(failedId);
  });
});

describe("authentication", () => {
  const unauthorized = {
    status: 401,
    code: "unauthorized",
    title: "Unauthorized",
  };

  it("answers 401 without an Authorization header", async () => {
    const { response, body } = await send(
      apiV2Request("/notes/abc", { token: null }),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
    expect(body).toMatchObject(unauthorized);
  });

  it("answers 401 for an unknown token", async () => {
    const { response, body } = await send(
      apiV2Request("/notes/abc", { token: "ff_api_unknown" }),
    );

    expect(response.status).toBe(401);
    expect(body).toMatchObject(unauthorized);
  });

  it("looks up only a token that is active and not revoked", async () => {
    await send(apiV2Request("/notes/abc"));

    expect(apiV2Prisma.agentToken.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ isActive: true, revokedAt: null }),
      }),
    );
  });

  it("answers 401 for an expired token, and records no use", async () => {
    seedApiToken(
      apiTokenRow(undefined, {
        expiresAt: new Date(Date.now() - 1000),
      }),
    );

    const { response, body } = await send(apiV2Request("/notes/abc"));

    expect(response.status).toBe(401);
    expect(body).toMatchObject(unauthorized);
    expect(apiV2Prisma.agentToken.update).not.toHaveBeenCalled();
  });

  it("accepts a token whose expiry is still ahead", async () => {
    seedApiToken(
      apiTokenRow(undefined, {
        expiresAt: new Date(Date.now() + 60_000),
      }),
    );

    const { response } = await send(
      apiV2Request("/notes", { method: "POST", body: { title: "Hello" } }),
    );

    expect(response.status).toBe(201);
  });

  it("refuses a token outside the Bearer scheme", async () => {
    const request = apiV2Request("/notes/abc", { token: null });
    request.headers.set("Authorization", "Basic ZmZfYXBpXzE6");

    const { response } = await send(request);

    expect(response.status).toBe(401);
  });

  it("accepts an `ff_agent_` token as well as an `ff_api_` one", async () => {
    const { response } = await send(
      apiV2Request("/notes", {
        method: "POST",
        token: LEGACY_API_TOKEN,
        body: { title: "Hello" },
      }),
    );

    expect(response.status).toBe(201);
  });

  it("records the token's last use on an authenticated request", async () => {
    await send(apiV2Request("/notes/abc"));

    expect(apiV2Prisma.agentToken.update).toHaveBeenCalledWith({
      where: { id: API_TOKEN_ID },
      data: { lastUsedAt: expect.any(Date) },
    });
  });

  it("answers even when recording the last use fails", async () => {
    apiV2Prisma.agentToken.update.mockRejectedValue(new Error("db down"));

    const { response } = await send(
      apiV2Request("/notes", { method: "POST", body: { title: "Hello" } }),
    );

    expect(response.status).toBe(201);
  });
});

describe("CORS", () => {
  it("sends no CORS header, even to a browser origin", async () => {
    const request = apiV2Request("/notes", {
      method: "POST",
      body: { title: "Hello" },
    });
    request.headers.set("Origin", "https://client.test");

    const { response } = await send(request);

    const corsHeaders = [...response.headers.keys()].filter((name) =>
      name.startsWith("access-control-"),
    );
    expect(corsHeaders).toEqual([]);
  });
});
