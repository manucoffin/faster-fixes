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

type ResponseBody = { code: string } & Record<string, unknown>;

type SentRequest = {
  url: string;
  headers: Record<string, string>;
  body: string;
};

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

function sendTest(id: string, body?: unknown) {
  return apiV2App.request(
    apiV2Request(`/webhook_endpoints/${id}/test`, {
      method: "POST",
      body,
    }),
  );
}

async function bodyOf(response: Response) {
  return (await response.json()) as ResponseBody;
}

function sentRequest() {
  return send.mock.calls[0]?.[0] as SentRequest;
}

let endpoints: ReturnType<typeof webhookEndpointRow>[];

beforeEach(() => {
  resetApiV2Doubles();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", ENCRYPTION_KEY);
  onPlan(SubscriptionPlanName.Agency);
  seedToken(["webhooks:write"]);
  send.mockReset().mockResolvedValue({
    kind: "response",
    isSuccess: false,
    statusCode: 500,
    durationMs: 80,
    responseExcerpt: "boom",
  });
  inngestSend.mockClear();
  endpoints = [
    // Registered for feedback.created then comment.created.
    webhookEndpointRow("mine"),
    {
      ...webhookEndpointRow("paused", {
        disabledAt: "2026-12-10T09:00:00.000Z",
        disabledCause: "member",
        failingSince: "2026-12-09T09:00:00.000Z",
      }),
    },
    webhookEndpointRow("theirs", { organizationId: "organization_2" }),
  ];
  const secrets: WebhookSigningSecretRow[] = endpoints.map(({ id }) => ({
    id: `secret_${id}`,
    endpointId: id,
    secretEncrypted: encryptWithKey(SECRET, Buffer.from(ENCRYPTION_KEY, "hex")),
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
    expiresAt: null,
  }));
  fakeWebhookEndpointTable(endpoints);
  fakeWebhookSigningSecretTable(secrets);
  fakeWebhookDeliveryTable([], { endpoints, signingSecrets: secrets });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/v2/webhook_endpoints/{id}/test", () => {
  it("sends a test event of the endpoint's first type and answers 200 with the test Delivery and what the receiver said", async () => {
    const response = await sendTest("mine");

    expect(response.status).toBe(200);
    const body = await bodyOf(response);
    const eventId = (body.event as { id: string }).id;
    expect(eventId).toMatch(/^evt_test_[0-9a-f]{32}$/);
    expect(body).toEqual({
      id: expect.any(String),
      webhook_endpoint_id: "mine",
      event: { id: eventId, type: "feedback.created" },
      status: "failed",
      test: true,
      attempt_count: 1,
      stop_reason: null,
      next_attempt_at: null,
      completed_at: NOW.toISOString(),
      created_at: NOW.toISOString(),
      payload: expect.objectContaining({
        id: eventId,
        type: "feedback.created",
      }),
      attempts: [
        {
          id: expect.any(String),
          attempted_at: NOW.toISOString(),
          manual: false,
          duration_ms: 80,
          response_status: 500,
          failure_reason: null,
          response_body: "boom",
          request_headers: expect.objectContaining({ "webhook-id": eventId }),
        },
      ],
    });
  });

  it("sends the chosen type, signed, with the body the Delivery shows", async () => {
    const body = await bodyOf(
      await sendTest("mine", { type: "comment.created" }),
    );

    const request = sentRequest();
    expect(request.url).toBe("https://hooks.example.com/mine");
    expect(JSON.parse(request.body)).toEqual(body.payload);
    expect(body.payload).toMatchObject({ type: "comment.created" });
    expect(() =>
      new Webhook(SECRET).verify(request.body, request.headers),
    ).not.toThrow();
  });

  it("answers 200 when the receiver answered nothing", async () => {
    send.mockResolvedValue({
      kind: "failure",
      isSuccess: false,
      reason: "timeout",
      durationMs: 10_000,
    });

    const response = await sendTest("mine");

    expect(response.status).toBe(200);
    expect((await bodyOf(response)).attempts).toEqual([
      expect.objectContaining({
        response_status: null,
        failure_reason: "Timed out: no complete response within 10 seconds.",
      }),
    ]);
  });

  it("works on a Disabled endpoint and leaves its health untouched, with no email", async () => {
    const response = await sendTest("paused");

    expect(response.status).toBe(200);
    expect(endpoints[1]).toMatchObject({
      disabledAt: new Date("2026-12-10T09:00:00.000Z"),
      failingSince: new Date("2026-12-09T09:00:00.000Z"),
      failureEmailSent: false,
    });
    expect(inngestSend).not.toHaveBeenCalled();
  });

  it("answers 400 on #/type for a type the endpoint is not registered for, and sends nothing", async () => {
    const response = await sendTest("mine", { type: "feedback.updated" });

    expect(response.status).toBe(400);
    expect(await bodyOf(response)).toMatchObject({
      code: "validation_failed",
      errors: [expect.objectContaining({ pointer: "#/type" })],
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("answers 400 for a type outside the catalogue or an unknown field", async () => {
    expect((await sendTest("mine", { type: "feedback.deleted" })).status).toBe(
      400,
    );
    expect((await sendTest("mine", { mode: "loud" })).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("answers 404 for an endpoint of another Organization", async () => {
    const response = await sendTest("theirs");

    expect(response.status).toBe(404);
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

    const response = await sendTest("mine");

    expect(response.status).toBe(403);
    expect((await bodyOf(response)).code).toBe(code);
    expect(send).not.toHaveBeenCalled();
  });

  it("answers 403 plan_feature_unavailable on a Plan without webhooks", async () => {
    onPlan(null);

    const response = await sendTest("mine");

    expect(response.status).toBe(403);
    expect((await bodyOf(response)).code).toBe("plan_feature_unavailable");
  });

  it("answers 503 webhooks_not_configured without the encryption key", async () => {
    vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "");

    const response = await sendTest("mine");

    expect(response.status).toBe(503);
    expect((await bodyOf(response)).code).toBe("webhooks_not_configured");
  });
});
