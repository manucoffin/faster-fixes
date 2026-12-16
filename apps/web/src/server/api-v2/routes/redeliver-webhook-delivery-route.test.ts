import { Webhook } from "standardwebhooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SubscriptionPlanName } from "@/app/_domains/subscription";
import { encryptWithKey } from "@/utils/crypto/aes-gcm";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  fakeWebhookDeliveryTable,
  fakeWebhookEndpointTable,
  fakeWebhookSigningSecretTable,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  webhookDeliveryRow,
  webhookEndpointRow,
  type WebhookSigningSecretRow,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const inngestSend = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

// The network: every other part of the Attempt runs for real.
/** What the network send answers, as the Attempt reads it. */
type SendOutput =
  | {
      kind: "response";
      isSuccess: boolean;
      statusCode: number;
      durationMs: number;
      responseExcerpt: string;
    }
  | { kind: "failure"; isSuccess: false; reason: string; durationMs: number };
const send = vi.fn<(request: SentRequest) => Promise<SendOutput>>();
vi.mock("@/app/_domains/webhooks/_services/send-webhook-attempt", () => ({
  sendWebhookAttempt: send,
}));

const { apiV2App } = await import("../app");

const ENCRYPTION_KEY = "ab".repeat(32);
const NOW = new Date("2026-12-16T10:00:00.000Z");
const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const VERSION_1_BODY = { id: "evt_d1", event: "feedback.created" };
const VERSION_2_BODY = { id: "evt_d1", type: "feedback.created" };

type ResponseBody = { code: string } & Record<string, unknown>;

type SentRequest = { headers: Record<string, string>; body: string };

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

function redeliver(endpointId: string, deliveryId: string) {
  return apiV2App.request(
    apiV2Request(
      `/webhook_endpoints/${endpointId}/deliveries/${deliveryId}/redeliver`,
      { method: "POST" },
    ),
  );
}

async function bodyOf(response: Response) {
  return (await response.json()) as ResponseBody;
}

const failedAttempt = {
  id: "a1",
  attemptedAt: new Date("2026-12-03T09:00:01.000Z"),
  durationMs: 10000,
  responseStatus: null,
  failureReason: "Timed out: no complete response within 10 seconds.",
  responseBody: null,
  requestHeaders: { "webhook-id": "evt_d1" },
  isManual: false,
};

let deliveries: ReturnType<typeof webhookDeliveryRow>[];

beforeEach(() => {
  resetApiV2Doubles();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", ENCRYPTION_KEY);
  onPlan(SubscriptionPlanName.Agency);
  seedToken(["webhooks:write"]);
  send.mockReset().mockResolvedValue({
    kind: "response",
    isSuccess: true,
    statusCode: 200,
    durationMs: 180,
    responseExcerpt: "ok",
  });
  inngestSend.mockClear();
  const endpoints = [
    webhookEndpointRow("mine"),
    webhookEndpointRow("sibling"),
    webhookEndpointRow("paused", {
      disabledAt: "2026-12-10T09:00:00.000Z",
      disabledCause: "member",
    }),
    webhookEndpointRow("theirs", { organizationId: "organization_2" }),
  ];
  const secrets: WebhookSigningSecretRow[] = endpoints.map(({ id }) => ({
    id: `secret_${id}`,
    endpointId: id,
    secretEncrypted: encryptWithKey(SECRET, Buffer.from(ENCRYPTION_KEY, "hex")),
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
    expiresAt: null,
  }));
  deliveries = [
    webhookDeliveryRow("d1", {
      endpointId: "mine",
      status: "failed",
      completedAt: "2026-12-03T09:30:00.000Z",
      snapshots: { 1: VERSION_1_BODY, 2: VERSION_2_BODY },
      attempts: [failedAttempt],
    }),
    webhookDeliveryRow("d_pending", { endpointId: "mine", status: "pending" }),
    webhookDeliveryRow("d_test", {
      endpointId: "mine",
      status: "failed",
      isTest: true,
    }),
    webhookDeliveryRow("d_deleted", {
      endpointId: "mine",
      status: "failed",
      snapshots: {},
    }),
    webhookDeliveryRow("d_paused", { endpointId: "paused", status: "failed" }),
    webhookDeliveryRow("d_theirs", { endpointId: "theirs", status: "failed" }),
  ];
  fakeWebhookEndpointTable(endpoints);
  fakeWebhookSigningSecretTable(secrets);
  fakeWebhookDeliveryTable(deliveries, { endpoints, signingSecrets: secrets });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/v2/webhook_endpoints/{id}/deliveries/{delivery_id}/redeliver", () => {
  it("makes one manual Attempt and answers 200 with the Delivery, completed by the success, and its Attempts", async () => {
    const response = await redeliver("mine", "d1");

    expect(response.status).toBe(200);
    expect(await bodyOf(response)).toEqual({
      id: "d1",
      webhook_endpoint_id: "mine",
      event: { id: "evt_d1", type: "feedback.created" },
      status: "succeeded",
      test: false,
      attempt_count: 2,
      stop_reason: null,
      next_attempt_at: null,
      completed_at: NOW.toISOString(),
      created_at: "2026-12-03T09:00:00.000Z",
      payload: VERSION_2_BODY,
      attempts: [
        expect.objectContaining({ id: "a1", manual: false }),
        {
          id: expect.any(String),
          attempted_at: NOW.toISOString(),
          manual: true,
          duration_ms: 180,
          response_status: 200,
          failure_reason: null,
          response_body: "ok",
          request_headers: expect.objectContaining({ "webhook-id": "evt_d1" }),
        },
      ],
    });
    expect(send).toHaveBeenCalledOnce();
  });

  it("sends the same event, id and body, signed again", async () => {
    await redeliver("mine", "d1");

    const request = send.mock.calls[0]?.[0] as SentRequest;
    expect(JSON.parse(request.body)).toEqual(VERSION_2_BODY);
    expect(request.headers["webhook-id"]).toBe("evt_d1");
    expect(() =>
      new Webhook(SECRET).verify(request.body, request.headers),
    ).not.toThrow();
  });

  it("answers 200 whatever the receiver answered", async () => {
    send.mockResolvedValue({
      kind: "response",
      isSuccess: false,
      statusCode: 502,
      durationMs: 90,
      responseExcerpt: "Bad gateway",
    });

    const response = await redeliver("mine", "d1");

    expect(response.status).toBe(200);
    const { attempts } = await bodyOf(response);
    expect((attempts as unknown[]).at(-1)).toMatchObject({
      response_status: 502,
      response_body: "Bad gateway",
      manual: true,
    });
  });

  it.each([
    ["delivery_pending", "mine", "d_pending"],
    ["test_delivery", "mine", "d_test"],
    ["payload_deleted", "mine", "d_deleted"],
    ["webhook_endpoint_disabled", "paused", "d_paused"],
  ])(
    "answers 409 %s and sends nothing",
    async (code, endpointId, deliveryId) => {
      const response = await redeliver(endpointId, deliveryId);

      expect(response.status).toBe(409);
      expect((await bodyOf(response)).code).toBe(code);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["a Delivery of another endpoint", "sibling", "d1"],
    ["an unknown Delivery", "mine", "missing"],
    ["an endpoint of another Organization", "theirs", "d_theirs"],
  ])("answers 404 for %s", async (_, endpointId, deliveryId) => {
    const response = await redeliver(endpointId, deliveryId);

    expect(response.status).toBe(404);
    expect((await bodyOf(response)).code).toBe("not_found");
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    [
      "without webhooks:write",
      ["webhooks:read"],
      undefined,
      "insufficient_scope",
    ],
    [
      "for a token restricted to some Projects",
      ["webhooks:write"],
      [PROJECT_ID],
      "full_project_coverage_required",
    ],
  ])("answers 403 %s", async (_, scopes, chosenProjectIds, code) => {
    seedToken(scopes, chosenProjectIds);

    const response = await redeliver("mine", "d1");

    expect(response.status).toBe(403);
    expect((await bodyOf(response)).code).toBe(code);
    expect(send).not.toHaveBeenCalled();
  });

  it("answers 403 plan_feature_unavailable on a Plan without webhooks", async () => {
    onPlan(null);

    const response = await redeliver("mine", "d1");

    expect(response.status).toBe(403);
    expect((await bodyOf(response)).code).toBe("plan_feature_unavailable");
  });

  it("answers 503 webhooks_not_configured without the encryption key", async () => {
    vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "");

    const response = await redeliver("mine", "d1");

    expect(response.status).toBe(503);
    expect((await bodyOf(response)).code).toBe("webhooks_not_configured");
  });
});
