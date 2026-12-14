/**
 * Shared doubles for the API v2 tests, one level above the v1 doubles: the
 * tests hand a `Request` to the whole app, so the middlewares run too.
 *
 * Test-only module: nothing under `src/` imports it at runtime.
 */

import { createHash } from "node:crypto";

import { vi } from "vitest";

export const API_TOKEN = "ff_api_v2characterization";
export const LEGACY_API_TOKEN = "ff_agent_v2characterization";
export const API_TOKEN_ID = "token_1";
export const ORGANIZATION_ID = "organization_1";

const BASE_URL = "https://app.test/api/v2";

export function tokenHashOf(rawToken: string) {
  return createHash("sha256").update(rawToken).digest("hex");
}

/** The stored token, as the authentication lookup selects it. */
export function apiTokenRow(rawToken: string = API_TOKEN) {
  return {
    id: API_TOKEN_ID,
    name: "Release bot",
    scopes: ["feedbacks:read", "feedbacks:write"],
    tokenHash: tokenHashOf(rawToken),
    organizationId: ORGANIZATION_ID,
    createdAt: new Date("2026-12-01T09:30:00.000Z"),
  };
}

export const apiV2Prisma = {
  agentToken: { findFirst: vi.fn(), update: vi.fn() },
};

/**
 * Defaults that let a well-formed request reach its handler: the database
 * knows the token whose hash is asked for, and the `lastUsedAt` stamp
 * succeeds. Each test narrows from there.
 */
export function resetApiV2Doubles() {
  vi.clearAllMocks();

  apiV2Prisma.agentToken.findFirst.mockImplementation(
    async ({ where }: { where: { tokenHash: string } }) => {
      for (const rawToken of [API_TOKEN, LEGACY_API_TOKEN]) {
        if (where.tokenHash === tokenHashOf(rawToken)) {
          return apiTokenRow(rawToken);
        }
      }
      return null;
    },
  );
  // Fire-and-forget write: the middleware only calls `.catch` on it.
  apiV2Prisma.agentToken.update.mockResolvedValue(undefined);
}

type ApiV2RequestInit = {
  method?: string;
  /** `null` sends no `Authorization` header at all. */
  token?: string | null;
  body?: unknown;
  /** Sent as-is, so a test can send unreadable JSON. */
  rawBody?: string;
  contentType?: string;
};

/** A request to `path` under `/api/v2`, authenticated by default. */
export function apiV2Request(path: string, init: ApiV2RequestInit = {}) {
  const { method = "GET", token = API_TOKEN, body, rawBody } = init;
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const payload =
    rawBody ?? (body === undefined ? undefined : JSON.stringify(body));
  if (payload !== undefined) {
    headers.set("Content-Type", init.contentType ?? "application/json");
  }

  return new Request(`${BASE_URL}${path}`, { method, headers, body: payload });
}
