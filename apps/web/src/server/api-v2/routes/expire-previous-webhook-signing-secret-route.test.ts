import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SubscriptionPlanName } from "@/app/_domains/subscription";

import {
  apiV2Request,
  codeOf,
  fakeWebhookEndpointTable,
  fakeWebhookSigningSecretTable,
  onPlan,
  resetApiV2Doubles,
  seedApiTokenScopes,
  webhookEndpointRow,
  type WebhookSigningSecretRow,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", () => import("../api-v2-prisma-test-doubles"));

const { apiV2App } = await import("../app");

const NOW = new Date("2026-12-16T10:00:00.000Z");

function expire(id: string) {
  return apiV2App.request(
    apiV2Request(`/webhook_endpoints/${id}/signing_secret/previous`, {
      method: "DELETE",
    }),
  );
}

function secret(
  id: string,
  endpointId: string,
  expiresAt: string | null,
): WebhookSigningSecretRow {
  return {
    id,
    endpointId,
    secretEncrypted: "stored",
    createdAt: new Date("2026-12-16T08:00:00.000Z"),
    expiresAt: expiresAt ? new Date(expiresAt) : null,
  };
}

let secrets: WebhookSigningSecretRow[];

beforeEach(() => {
  resetApiV2Doubles();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  onPlan(SubscriptionPlanName.Agency);
  seedApiTokenScopes(["webhooks:write"]);
  fakeWebhookEndpointTable([
    webhookEndpointRow("mine"),
    webhookEndpointRow("theirs", { organizationId: "organization_2" }),
  ]);
  secrets = [
    secret("mine_previous", "mine", "2026-12-17T08:00:00.000Z"),
    secret("mine_current", "mine", null),
    secret("theirs_previous", "theirs", "2026-12-17T08:00:00.000Z"),
    secret("theirs_current", "theirs", null),
  ];
  fakeWebhookSigningSecretTable(secrets);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("DELETE /api/v2/webhook_endpoints/{id}/signing_secret/previous", () => {
  it("answers 204 and keeps the current secret only, then 404", async () => {
    const first = await expire("mine");

    expect(first.status).toBe(204);
    expect(await first.text()).toBe("");
    expect(secrets.map((row) => row.id)).toEqual([
      "mine_current",
      "theirs_previous",
      "theirs_current",
    ]);

    const second = await expire("mine");
    expect(second.status).toBe(404);
    expect(await codeOf(second)).toBe("not_found");
  });

  it("answers 404 once the overlap is over", async () => {
    vi.setSystemTime(new Date("2026-12-17T09:00:00.000Z"));

    const response = await expire("mine");

    expect(response.status).toBe(404);
    expect(secrets).toHaveLength(4);
  });

  it("works while the encryption key is missing", async () => {
    vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "");

    expect((await expire("mine")).status).toBe(204);
  });

  it("answers an endpoint of another Organization with 404 and keeps its secrets", async () => {
    const response = await expire("theirs");

    expect(response.status).toBe(404);
    expect(secrets).toHaveLength(4);
  });
});
