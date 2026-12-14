import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN,
  API_TOKEN_ID,
  apiV2Request,
  resetApiV2Doubles,
} from "./api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("./api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("./app");

beforeEach(() => {
  resetApiV2Doubles();
});

describe("GET /api/v2/token", () => {
  it("returns the calling token's id, name, scopes and creation date", async () => {
    const response = await apiV2App.fetch(apiV2Request("/token"));

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/);
    expect(response.headers.get("X-Request-Id")).toBeTruthy();
    expect(await response.json()).toEqual({
      id: API_TOKEN_ID,
      name: "Release bot",
      scopes: ["feedbacks:read", "feedbacks:write"],
      created_at: "2026-12-01T09:30:00.000Z",
    });
  });

  it("never returns the secret, its hash or its last four characters", async () => {
    const response = await apiV2App.fetch(apiV2Request("/token"));
    const text = await response.text();

    expect(text).not.toContain(API_TOKEN);
    expect(text).not.toContain(API_TOKEN.slice(-4));
    expect(text).not.toMatch(/token_?hash|last_?four/i);
  });

  it("answers 401 without a token", async () => {
    const response = await apiV2App.fetch(
      apiV2Request("/token", { token: null }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: "unauthorized" });
  });

  it("answers 405 to a write on the path", async () => {
    const response = await apiV2App.fetch(
      apiV2Request("/token", { method: "DELETE" }),
    );

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET");
  });
});
