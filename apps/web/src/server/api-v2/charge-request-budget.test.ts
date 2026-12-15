import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  allowRequestBudget,
  apiV2Prisma,
  apiV2Request,
  blockRequestBudget,
  ORGANIZATION_ID,
  resetApiV2Doubles,
  seedApiTokenScopes,
} from "./api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("./api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("./app");

/** The `rateLimit` key each raw upsert was charged to. */
function chargedKeys() {
  return apiV2Prisma.$queryRaw.mock.calls.map((call: unknown[]) =>
    call
      .slice(1)
      .find((value) => typeof value === "string" && value.startsWith("v1:")),
  );
}

beforeEach(() => {
  resetApiV2Doubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-14T10:00:00.000Z"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("The request budget on v2", () => {
  it("charges a GET to the Organization's reads and publishes that counter", async () => {
    allowRequestBudget(128, 1_800_000);

    const response = await apiV2App.fetch(apiV2Request("/token"));

    expect(response.status).toBe(200);
    expect(chargedKeys()).toEqual([`v1:api:read:${ORGANIZATION_ID}`]);
    expect(response.headers.get("X-RateLimit-Limit")).toBe("1000");
    expect(response.headers.get("X-RateLimit-Remaining")).toBe("872");
    expect(response.headers.get("X-RateLimit-Reset")).toBe(
      String(Date.parse("2026-12-14T10:30:00.000Z") / 1000),
    );
  });

  it("charges any other method to the writes, at the write level of the Plan", async () => {
    const response = await apiV2App.fetch(
      apiV2Request("/feedbacks/batch", { method: "POST", body: { items: [] } }),
    );

    expect(response.status).toBe(400);
    expect(chargedKeys()).toEqual([`v1:api:write:${ORGANIZATION_ID}`]);
    expect(response.headers.get("X-RateLimit-Limit")).toBe("300");
  });

  it("keys the counters per Organization, never per token", async () => {
    await apiV2App.fetch(apiV2Request("/token"));
    seedApiTokenScopes(["feedbacks:read"]);
    await apiV2App.fetch(apiV2Request("/token"));

    expect(new Set(chargedKeys())).toEqual(
      new Set([`v1:api:read:${ORGANIZATION_ID}`]),
    );
  });

  it("applies the levels of the Pro and Agency Plans", async () => {
    for (const [plan, reads] of [
      ["pro", "10000"],
      ["agency", "30000"],
    ] as const) {
      apiV2Prisma.subscription.findFirst.mockResolvedValue({
        plan,
        status: "active",
      });

      const response = await apiV2App.fetch(apiV2Request("/token"));

      expect([plan, response.headers.get("X-RateLimit-Limit")]).toEqual([
        plan,
        reads,
      ]);
    }
  });

  it("sends the headers on an error response too", async () => {
    seedApiTokenScopes([]);

    const response = await apiV2App.fetch(apiV2Request("/feedbacks"));

    expect(response.status).toBe(403);
    expect(response.headers.get("X-RateLimit-Limit")).toBe("1000");
  });

  it("refuses past the budget with a 429 problem a caller can act on", async () => {
    blockRequestBudget();

    const response = await apiV2App.fetch(apiV2Request("/token"));

    expect(response.status).toBe(429);
    expect(response.headers.get("Content-Type")).toBe(
      "application/problem+json",
    );
    expect(response.headers.get("Retry-After")).toBe("1800");
    expect(response.headers.get("X-RateLimit-Limit")).toBe("1000");
    expect(response.headers.get("X-RateLimit-Remaining")).toBe("0");
    expect(await response.json()).toMatchObject({
      status: 429,
      code: "rate_limited",
      retry_after: 1800,
      detail:
        "The Organization has used its 1000 reads for this hour. Retry after 1800 seconds, when the window resets at 2026-12-14T10:30:00.000Z.",
    });
  });

  it("counts neither a 401 nor the OpenAPI document", async () => {
    const unauthorized = await apiV2App.fetch(
      apiV2Request("/token", { token: null }),
    );
    const document = await apiV2App.fetch(
      apiV2Request("/openapi.json", { token: null }),
    );

    expect(unauthorized.status).toBe(401);
    expect(document.status).toBe(200);
    expect(apiV2Prisma.$queryRaw).not.toHaveBeenCalled();
    expect(unauthorized.headers.get("X-RateLimit-Limit")).toBeNull();
    expect(document.headers.get("X-RateLimit-Limit")).toBeNull();
  });

  it("refuses nothing and sends no header off the cloud", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    blockRequestBudget();

    const response = await apiV2App.fetch(apiV2Request("/token"));

    expect(response.status).toBe(200);
    expect(apiV2Prisma.$queryRaw).not.toHaveBeenCalled();
    expect(response.headers.get("X-RateLimit-Limit")).toBeNull();
    expect(response.headers.get("X-RateLimit-Remaining")).toBeNull();
    expect(response.headers.get("X-RateLimit-Reset")).toBeNull();
  });
});
