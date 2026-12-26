import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiV2Request,
  codeOf,
  fakeWebhookEndpointTable,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiTokenScopes,
  webhookEndpointRow,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", () => import("../api-v2-prisma-test-doubles"));

const { apiV2App } = await import("../app");

function read(id: string) {
  return apiV2App.request(apiV2Request(`/webhook_endpoints/${id}`));
}

beforeEach(() => {
  resetApiV2Doubles();
  seedApiTokenScopes(["webhooks:read"]);
  fakeWebhookEndpointTable([
    webhookEndpointRow("mine", {
      projects: [{ id: PROJECT_ID, name: "Storefront" }],
      payloadVersion: 1,
      disabledAt: "2026-12-05T09:00:00.000Z",
      disabledCause: "faster_fixes",
      failingSince: "2026-12-02T09:00:00.000Z",
      createdAt: "2026-12-01T09:00:00.000Z",
      updatedAt: "2026-12-05T09:00:00.000Z",
    }),
    webhookEndpointRow("theirs", { organizationId: "organization_2" }),
  ]);
});

describe("GET /api/v2/webhook_endpoints/{id}", () => {
  it("returns the endpoint in the v2 conventions, and no secret", async () => {
    const response = await read("mine");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: "mine",
      url: "https://hooks.example.com/mine",
      description: null,
      event_types: ["feedback.created", "comment.created"],
      projects: [PROJECT_ID],
      payload_version: 1,
      disabled: true,
      disabled_reason: "failing",
      disabled_at: "2026-12-05T09:00:00.000Z",
      failing_since: "2026-12-02T09:00:00.000Z",
      created_at: "2026-12-01T09:00:00.000Z",
      updated_at: "2026-12-05T09:00:00.000Z",
    });
  });

  it("names payload_version_ended for a version 1 endpoint once API v1 is off", async () => {
    vi.stubEnv("API_V1_ENABLED", "false");

    const body = (await (await read("mine")).json()) as Record<string, unknown>;

    expect(body.disabled_reason).toBe("payload_version_ended");
  });

  it("works on a Plan without webhooks and with the encryption key missing", async () => {
    // No subscription row: the Organization is on the Free Plan.
    vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "");

    expect((await read("mine")).status).toBe(200);
  });

  it.each([
    ["of another Organization", "theirs"],
    ["that does not exist", "missing"],
  ])("answers 404 for an endpoint %s", async (_, id) => {
    const response = await read(id);

    expect(response.status).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
  });
});
