import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Request,
  OTHER_PROJECT_ID,
  seedApiToken,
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

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("API v2 once v1 is turned off", () => {
  it("answers GET /token as before with API_V1_ENABLED=false", async () => {
    vi.stubEnv("API_V1_ENABLED", "false");

    const response = await apiV2App.fetch(apiV2Request("/token"));

    expect(response.status).toBe(200);
  });
});

describe("GET /api/v2/token", () => {
  it("returns the calling token's id, name, scopes, coverage, expiry and creation date", async () => {
    const response = await apiV2App.fetch(apiV2Request("/token"));

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/);
    expect(response.headers.get("X-Request-Id")).toBeTruthy();
    expect(await response.json()).toEqual({
      id: API_TOKEN_ID,
      name: "Release bot",
      scopes: ["feedbacks:read", "feedbacks:write"],
      projects: null,
      expires_at: null,
      created_at: "2026-12-01T09:30:00.000Z",
    });
  });

  it("lists the chosen Projects and the expiry of a restricted token", async () => {
    seedApiToken(
      apiTokenRow(undefined, {
        chosenProjectIds: [OTHER_PROJECT_ID],
        expiresAt: new Date("2099-03-01T09:30:00.000Z"),
      }),
    );

    const response = await apiV2App.fetch(apiV2Request("/token"));

    expect(await response.json()).toMatchObject({
      projects: [OTHER_PROJECT_ID],
      expires_at: "2099-03-01T09:30:00.000Z",
    });
  });
});
