import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SubscriptionPlanName } from "@/app/_domains/subscription";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  fakeWebhookEndpointTable,
  fakeWebhookSigningSecretTable,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  webhookEndpointRow,
  type WebhookSigningSecretRow,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

const NOW = new Date("2026-12-16T10:00:00.000Z");

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

function onPlan(plan: SubscriptionPlanName | null) {
  apiV2Prisma.subscription.findFirst.mockResolvedValue(
    plan === null
      ? null
      : {
          plan,
          status: "active",
          periodEnd: new Date("2099-01-01T00:00:00.000Z"),
        },
  );
}

function expire(id: string) {
  return apiV2App.request(
    apiV2Request(`/webhook_endpoints/${id}/signing_secret/previous`, {
      method: "DELETE",
    }),
  );
}

async function codeOf(response: Response) {
  return ((await response.json()) as { code: string }).code;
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
  seedToken(["webhooks:write"]);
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

  it("refuses a Plan without webhooks with plan_feature_unavailable", async () => {
    onPlan(null);

    const response = await expire("mine");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("plan_feature_unavailable");
    expect(secrets).toHaveLength(4);
  });

  it("answers an endpoint of another Organization with 404 and keeps its secrets", async () => {
    const response = await expire("theirs");

    expect(response.status).toBe(404);
    expect(secrets).toHaveLength(4);
  });

  it("refuses webhooks:read with insufficient_scope", async () => {
    seedToken(["webhooks:read"]);

    const response = await expire("mine");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("insufficient_scope");
    expect(secrets).toHaveLength(4);
  });

  it("refuses a token restricted to some Projects", async () => {
    seedToken(["webhooks:write"], [PROJECT_ID]);

    const response = await expire("mine");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("full_project_coverage_required");
    expect(secrets).toHaveLength(4);
  });
});
