import { createRoute, z } from "@hono/zod-openapi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  blockRequestBudget,
  idempotencyKeyRows,
  LEGACY_API_TOKEN,
  resetApiV2Doubles,
  tokenHashOf,
} from "./api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("./api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { createApiV2App } = await import("./create-api-v2-app");

const KEY = "5f0c3a8e-7f0b-4c55-9d43-0a8c2b1e9f6d";

/** Each Note the probe created: a replay must not add one. */
let created: { title: string }[] = [];

/** The status the next `/answers` call answers with, once. */
const answerStatuses: number[] = [];

/**
 * The bare app with two probe `POST` routes: `/notes` creates a Note and
 * answers `201` with a `Location`; `/answers` answers whatever status the
 * test queued. The middlewares under test are the real ones.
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
          content: {
            "application/json": {
              schema: z.object({ title: z.string() }).strict(),
            },
          },
        },
      },
      responses: { 201: { description: "Created." } },
    }),
    (c) => {
      const note = c.req.valid("json");
      created.push(note);
      const id = `note_${created.length}`;
      return c.json({ id, ...note }, 201, { Location: `/notes/${id}` });
    },
  );
  app.openapi(
    createRoute({
      method: "post",
      path: "/answers",
      responses: { 200: { description: "Whatever was queued." } },
    }),
    (c) => {
      const status = answerStatuses.shift() ?? 200;
      if (status >= 500) throw new Error("The database is down.");
      created.push({ title: `answer ${status}` });
      return c.json({ status }, status as 200);
    },
  );
  app.openapi(
    createRoute({
      method: "get",
      path: "/notes",
      responses: { 200: { description: "Notes." } },
    }),
    (c) => c.json({ data: created }, 200),
  );

  return app;
}

const app = probeApp();

function postNote(title: string, init: { key?: string; token?: string } = {}) {
  return app.fetch(
    apiV2Request("/notes", {
      method: "POST",
      body: { title },
      token: init.token,
      headers: { "Idempotency-Key": init.key ?? KEY },
    }),
  );
}

function postAnswer(key = KEY) {
  return app.fetch(
    apiV2Request("/answers", {
      method: "POST",
      headers: { "Idempotency-Key": key },
    }),
  );
}

beforeEach(() => {
  resetApiV2Doubles();
  created = [];
  answerStatuses.length = 0;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Idempotency-Key on a v2 POST", () => {
  it("replays the first response to a retry with the same key and body, creating nothing twice", async () => {
    const first = await postNote("Fix the save button");
    const firstBody = await first.json();

    const retry = await postNote("Fix the save button");

    expect(retry.status).toBe(201);
    expect(await retry.json()).toEqual(firstBody);
    expect(retry.headers.get("Location")).toBe("/notes/note_1");
    expect(retry.headers.get("Content-Type")).toBe(
      first.headers.get("Content-Type"),
    );
    expect(retry.headers.get("Idempotent-Replayed")).toBe("true");
    expect(first.headers.get("Idempotent-Replayed")).toBeNull();
    expect(created).toHaveLength(1);
  });

  it("keeps the stored answer unreadable in the database, and replays it identically", async () => {
    const first = await app.fetch(
      apiV2Request("/notes", {
        method: "POST",
        body: { title: "https://acme.com?ff_token=a1b2c3 for jane@acme.com" },
        headers: { "Idempotency-Key": KEY },
      }),
    );
    const firstBody = await first.text();

    const stored = String(idempotencyKeyRows[0]!.responseBody);
    expect(stored).not.toContain("ff_token");
    expect(stored).not.toContain("jane@acme.com");
    expect(stored).not.toContain(firstBody);

    const retry = await app.fetch(
      apiV2Request("/notes", {
        method: "POST",
        body: { title: "https://acme.com?ff_token=a1b2c3 for jane@acme.com" },
        headers: { "Idempotency-Key": KEY },
      }),
    );
    expect(retry.status).toBe(201);
    expect(await retry.text()).toBe(firstBody);
    expect(retry.headers.get("Location")).toBe("/notes/note_1");
    expect(created).toHaveLength(1);
  });

  it("answers 409 idempotency_request_in_progress for a stored answer that no longer decrypts, never running twice", async () => {
    await postNote("Fix the save button");
    // The auth secret was rotated after the answer was stored.
    vi.stubEnv("BETTER_AUTH_SECRET", "a-rotated-auth-secret");

    const retry = await postNote("Fix the save button");

    expect(retry.status).toBe(409);
    expect(await retry.json()).toMatchObject({
      status: 409,
      code: "idempotency_request_in_progress",
    });
    expect(created).toHaveLength(1);
  });

  it("gives the replay its own X-Request-Id", async () => {
    const first = await postNote("Fix the save button");
    const retry = await postNote("Fix the save button");

    expect(retry.headers.get("X-Request-Id")).toBeTruthy();
    expect(retry.headers.get("X-Request-Id")).not.toBe(
      first.headers.get("X-Request-Id"),
    );
  });

  it("answers 422 idempotency_key_reused for the same key with another body, creating nothing", async () => {
    await postNote("Fix the save button");

    const reused = await postNote("Fix the footer");

    expect(reused.status).toBe(422);
    expect(reused.headers.get("Content-Type")).toBe("application/problem+json");
    expect(await reused.json()).toMatchObject({
      status: 422,
      code: "idempotency_key_reused",
    });
    expect(created).toEqual([{ title: "Fix the save button" }]);
  });

  it("answers 422 for the same key and body on another path", async () => {
    await postAnswer();

    const otherPath = await postNote("Fix the save button");

    expect(otherPath.status).toBe(422);
    expect(created).toHaveLength(1);
  });

  it("answers 409 idempotency_request_in_progress while the first request runs", async () => {
    await postNote("Fix the save button");
    // The first request has taken the key and not answered yet.
    Object.assign(idempotencyKeyRows[0]!, {
      state: "running",
      responseStatus: null,
      responseBody: null,
    });

    const concurrent = await postNote("Fix the save button");

    expect(concurrent.status).toBe(409);
    expect(await concurrent.json()).toMatchObject({
      status: 409,
      code: "idempotency_request_in_progress",
    });
    expect(created).toHaveLength(1);
  });

  it("does not keep a 5xx, so a retry with the key runs the request", async () => {
    answerStatuses.push(500);
    const failed = await postAnswer();
    expect(failed.status).toBe(500);

    const retry = await postAnswer();

    expect(retry.status).toBe(200);
    expect(retry.headers.get("Idempotent-Replayed")).toBeNull();
    expect(created).toEqual([{ title: "answer 200" }]);
  });

  it("does not keep a 401 or a 429 a handler answers", async () => {
    answerStatuses.push(401, 429);
    expect((await postAnswer()).status).toBe(401);
    expect((await postAnswer()).status).toBe(429);

    const retry = await postAnswer();

    expect(retry.status).toBe(200);
    expect(retry.headers.get("Idempotent-Replayed")).toBeNull();
  });

  it("takes no key on a request refused for an unknown token", async () => {
    const refused = await postNote("Fix the save button", {
      token: "ff_api_unknown",
    });
    expect(refused.status).toBe(401);

    const retry = await postNote("Fix the save button");

    expect(retry.status).toBe(201);
    expect(retry.headers.get("Idempotent-Replayed")).toBeNull();
  });

  it("takes no key on a request past the request budget", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    blockRequestBudget();
    expect((await postNote("Fix the save button")).status).toBe(429);
    expect(idempotencyKeyRows).toHaveLength(0);
  });

  it("replays a 4xx the first request answered", async () => {
    answerStatuses.push(403);
    const first = await postAnswer();
    expect(first.status).toBe(403);

    const retry = await postAnswer();

    expect(retry.status).toBe(403);
    expect(retry.headers.get("Idempotent-Replayed")).toBe("true");
    expect(created).toHaveLength(1);
  });

  it("keeps the responses of two API tokens apart when they send the same key", async () => {
    apiV2Prisma.agentToken.findFirst.mockImplementation(
      async ({ where }: { where: { tokenHash: string } }) => {
        const row = apiTokenRow();
        if (where.tokenHash === row.tokenHash) return row;
        if (where.tokenHash === tokenHashOf(LEGACY_API_TOKEN)) {
          return { ...apiTokenRow(LEGACY_API_TOKEN), id: "token_2" };
        }
        return null;
      },
    );

    const first = await postNote("Fix the save button");
    const otherToken = await postNote("Fix the save button", {
      token: LEGACY_API_TOKEN,
    });

    expect(otherToken.status).toBe(201);
    expect(otherToken.headers.get("Idempotent-Replayed")).toBeNull();
    expect(await otherToken.json()).not.toEqual(await first.json());
    expect(created).toHaveLength(2);
    expect(idempotencyKeyRows.map(({ tokenId }) => tokenId)).toEqual([
      API_TOKEN_ID,
      "token_2",
    ]);
  });

  it("forgets a key past its 24 hours, so the request runs again", async () => {
    await postNote("Fix the save button");
    idempotencyKeyRows[0]!.expiresAt = new Date(Date.now() - 1);

    const later = await postNote("Fix the footer");

    expect(later.status).toBe(201);
    expect(created).toHaveLength(2);
  });

  it("runs every request without the header", async () => {
    for (let i = 0; i < 2; i += 1) {
      const response = await app.fetch(
        apiV2Request("/notes", {
          method: "POST",
          body: { title: "Fix the save button" },
        }),
      );
      expect(response.status).toBe(201);
    }

    expect(created).toHaveLength(2);
    expect(idempotencyKeyRows).toHaveLength(0);
  });

  it("ignores the header on a GET", async () => {
    const response = await app.fetch(
      apiV2Request("/notes", { headers: { "Idempotency-Key": KEY } }),
    );

    expect(response.status).toBe(200);
    expect(idempotencyKeyRows).toHaveLength(0);
  });

  it.each([
    ["an empty key", ""],
    ["a key longer than 255 characters", "k".repeat(256)],
    ["a key with a space", "my key"],
  ])("answers 400 for %s", async (_case, key) => {
    const response = await postNote("Fix the save button", { key });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "validation_failed",
      errors: [
        {
          pointer: "header:Idempotency-Key",
          code: "invalid_idempotency_key",
        },
      ],
    });
    expect(created).toHaveLength(0);
  });
});
