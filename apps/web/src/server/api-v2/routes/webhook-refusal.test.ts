import { beforeEach, describe, expect, it, vi } from "vitest";

import { SubscriptionPlanName } from "@/app/_domains/subscription";

import {
  apiV2Request,
  codeOf,
  fakeWebhookDeliveryTable,
  fakeWebhookEndpointTable,
  fakeWebhookSigningSecretTable,
  onPlan,
  resetApiV2Doubles,
  seedApiTokenScopes,
  webhookDeliveryRow,
  webhookEndpointRow,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", () => import("../api-v2-prisma-test-doubles"));

const { apiV2App } = await import("../app");

function storedWebhooks() {
  const secret = {
    endpointId: "mine",
    secretEncrypted: "stored",
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
  };
  return {
    endpoints: [webhookEndpointRow("mine")],
    deliveries: [
      webhookDeliveryRow("d1", { endpointId: "mine", status: "failed" }),
    ],
    secrets: [
      { ...secret, id: "current", expiresAt: null },
      {
        ...secret,
        id: "previous",
        expiresAt: new Date("2099-01-01T00:00:00.000Z"),
      },
    ],
  };
}

let stored: ReturnType<typeof storedWebhooks>;

beforeEach(() => {
  resetApiV2Doubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "ab".repeat(32));
  onPlan(SubscriptionPlanName.Agency);
  seedApiTokenScopes(["webhooks:write"]);
  stored = storedWebhooks();
  fakeWebhookEndpointTable(stored.endpoints);
  fakeWebhookSigningSecretTable(stored.secrets);
  fakeWebhookDeliveryTable(stored.deliveries);
});

async function expectRefusal(
  method: string,
  path: string,
  body: unknown,
  refusal: { status: number; code: string },
) {
  const response = await apiV2App.request(
    apiV2Request(`/webhook_endpoints/mine${path}`, { method, body }),
  );

  expect(response.status).toBe(refusal.status);
  expect(await codeOf(response)).toBe(refusal.code);
  expect(stored).toEqual(storedWebhooks());
}

describe("the refusals every Webhook endpoint operation shares", () => {
  it.each<[string, string, unknown?]>([
    ["PATCH", "", { description: "Dashboard" }],
    ["POST", "/signing_secret/rotate"],
    ["DELETE", "/signing_secret/previous"],
    ["POST", "/test"],
    ["POST", "/deliveries/d1/redeliver"],
  ])(
    "answers 403 to %s /webhook_endpoints/{id}%s on a Plan without webhooks",
    async (method, path, body) => {
      onPlan(null);

      await expectRefusal(method, path, body, {
        status: 403,
        code: "plan_feature_unavailable",
      });
    },
  );

  it.each([
    ["GET", "/signing_secret"],
    ["POST", "/signing_secret/rotate"],
    ["POST", "/test"],
    ["POST", "/deliveries/d1/redeliver"],
  ])(
    "answers 503 to %s /webhook_endpoints/{id}%s without the encryption key",
    async (method, path) => {
      vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "");

      await expectRefusal(method, path, undefined, {
        status: 503,
        code: "webhooks_not_configured",
      });
    },
  );
});
