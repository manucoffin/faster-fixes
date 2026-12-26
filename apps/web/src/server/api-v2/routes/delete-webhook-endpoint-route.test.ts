import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiV2Request,
  fakeWebhookEndpointTable,
  resetApiV2Doubles,
  seedApiTokenScopes,
  webhookEndpointRow,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", () => import("../api-v2-prisma-test-doubles"));

const { apiV2App } = await import("../app");

function remove(id: string) {
  return apiV2App.request(
    apiV2Request(`/webhook_endpoints/${id}`, { method: "DELETE" }),
  );
}

let rows: ReturnType<typeof webhookEndpointRow>[];

beforeEach(() => {
  resetApiV2Doubles();
  seedApiTokenScopes(["webhooks:write"]);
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
});
