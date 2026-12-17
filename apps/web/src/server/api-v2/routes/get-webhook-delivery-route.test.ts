import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Request,
  fakeWebhookDeliveryTable,
  fakeWebhookEndpointTable,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  webhookDeliveryRow,
  webhookEndpointRow,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

const VERSION_1_BODY = { id: "evt_d_both", event: "feedback.created" };
const VERSION_2_BODY = { id: "evt_d_both", type: "feedback.created" };

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

function read(endpointId: string, deliveryId: string) {
  return apiV2App.request(
    apiV2Request(`/webhook_endpoints/${endpointId}/deliveries/${deliveryId}`),
  );
}

async function codeOf(response: Response) {
  return ((await response.json()) as { code: string }).code;
}

beforeEach(() => {
  resetApiV2Doubles();
  seedToken(["webhooks:read"]);
  fakeWebhookEndpointTable([
    webhookEndpointRow("mine"),
    webhookEndpointRow("sibling"),
    webhookEndpointRow("old", { payloadVersion: 1 }),
    webhookEndpointRow("theirs", { organizationId: "organization_2" }),
  ]);
  fakeWebhookDeliveryTable([
    webhookDeliveryRow("d1", {
      endpointId: "mine",
      status: "failed",
      completedAt: "2026-12-03T09:30:00.000Z",
      snapshots: { 1: VERSION_1_BODY, 2: VERSION_2_BODY },
      attempts: [
        {
          id: "a1",
          attemptedAt: new Date("2026-12-03T09:00:01.000Z"),
          durationMs: 10000,
          responseStatus: null,
          failureReason: "Timed out: no complete response within 10 seconds.",
          responseBody: null,
          requestHeaders: { "webhook-id": "evt_d1" },
          isManual: false,
        },
        {
          id: "a2",
          attemptedAt: new Date("2026-12-03T09:30:00.000Z"),
          durationMs: 90,
          responseStatus: 502,
          failureReason: null,
          responseBody: "Bad gateway",
          requestHeaders: { "webhook-id": "evt_d1" },
          isManual: true,
        },
      ],
    }),
    webhookDeliveryRow("d_old", {
      endpointId: "old",
      payloadVersion: 1,
      snapshots: { 1: VERSION_1_BODY, 2: VERSION_2_BODY },
    }),
    webhookDeliveryRow("d_deleted", { endpointId: "mine", snapshots: {} }),
    webhookDeliveryRow("d_theirs", { endpointId: "theirs" }),
  ]);
});

describe("GET /api/v2/webhook_endpoints/{id}/deliveries/{delivery_id}", () => {
  it("returns the Delivery, the body of the endpoint's version and its Attempts", async () => {
    const response = await read("mine", "d1");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: "d1",
      webhook_endpoint_id: "mine",
      event: { id: "evt_d1", type: "feedback.created" },
      status: "failed",
      test: false,
      attempt_count: 2,
      stop_reason: null,
      next_attempt_at: null,
      completed_at: "2026-12-03T09:30:00.000Z",
      created_at: "2026-12-03T09:00:00.000Z",
      payload: VERSION_2_BODY,
      attempts: [
        {
          id: "a1",
          attempted_at: "2026-12-03T09:00:01.000Z",
          manual: false,
          duration_ms: 10000,
          response_status: null,
          failure_reason: "Timed out: no complete response within 10 seconds.",
          response_body: null,
          request_headers: { "webhook-id": "evt_d1" },
        },
        {
          id: "a2",
          attempted_at: "2026-12-03T09:30:00.000Z",
          manual: true,
          duration_ms: 90,
          response_status: 502,
          failure_reason: null,
          response_body: "Bad gateway",
          request_headers: { "webhook-id": "evt_d1" },
        },
      ],
    });
  });

  it("returns the version 1 body to a version 1 endpoint", async () => {
    const body = (await (await read("old", "d_old")).json()) as {
      payload: unknown;
    };

    expect(body.payload).toEqual(VERSION_1_BODY);
  });

  it("returns a null payload once deleted", async () => {
    const body = (await (await read("mine", "d_deleted")).json()) as {
      payload: unknown;
    };

    expect(body.payload).toBeNull();
  });

  it("reads a Delivery's Feedback content without feedbacks:read, on a Plan without webhooks", async () => {
    // The token holds webhooks:read alone, and no subscription row exists.
    vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "");

    expect((await read("mine", "d1")).status).toBe(200);
  });

  it.each([
    ["a Delivery of another endpoint", "sibling", "d1"],
    ["an unknown Delivery", "mine", "missing"],
    ["an endpoint of another Organization", "theirs", "d_theirs"],
  ])("answers 404 for %s", async (_, endpointId, deliveryId) => {
    const response = await read(endpointId, deliveryId);

    expect(response.status).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
  });

  it("answers 403 insufficient_scope without webhooks:read", async () => {
    seedToken(["feedbacks:read"]);

    const response = await read("mine", "d1");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("insufficient_scope");
  });

  it("answers 403 full_project_coverage_required for a restricted token", async () => {
    seedToken(["webhooks:read"], [PROJECT_ID]);

    const response = await read("mine", "d1");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("full_project_coverage_required");
  });
});
