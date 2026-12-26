import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Request,
  fakeWebhookEndpointTable,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  webhookEndpointRow,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

function remove(id: string) {
  return apiV2App.request(
    apiV2Request(`/webhook_endpoints/${id}`, { method: "DELETE" }),
  );
}

async function codeOf(response: Response) {
  return ((await response.json()) as { code: string }).code;
}

let rows: ReturnType<typeof webhookEndpointRow>[];

beforeEach(() => {
  resetApiV2Doubles();
  seedToken(["webhooks:write"]);
  rows = [
    webhookEndpointRow("mine"),
    webhookEndpointRow("theirs", { organizationId: "organization_2" }),
  ];
  fakeWebhookEndpointTable(rows);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("DELETE /api/v2/webhook_endpoints/{id}", () => {
  it("answers 204, then 404", async () => {
    const first = await remove("mine");

    expect(first.status).toBe(204);
    expect(await first.text()).toBe("");
    expect(rows.map((row) => row.id)).toEqual(["theirs"]);

    const second = await remove("mine");
    expect(second.status).toBe(404);
  });

  it("works on a Plan without webhooks and with the encryption key missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "");

    // No subscription: the free Plan, which has no webhooks.
    expect((await remove("mine")).status).toBe(204);
  });

  it("answers an endpoint of another Organization with 404 and keeps it", async () => {
    const response = await remove("theirs");

    expect(response.status).toBe(404);
    expect(rows).toHaveLength(2);
  });

  it("refuses webhooks:read with insufficient_scope", async () => {
    seedToken(["webhooks:read"]);

    const response = await remove("mine");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("insufficient_scope");
    expect(rows).toHaveLength(2);
  });

  it("refuses a token restricted to some Projects", async () => {
    seedToken(["webhooks:write"], [PROJECT_ID]);

    const response = await remove("mine");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("full_project_coverage_required");
    expect(rows).toHaveLength(2);
  });
});
