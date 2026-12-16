import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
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

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

function list(endpointId: string, query = "") {
  return apiV2App.request(
    apiV2Request(`/webhook_endpoints/${endpointId}/deliveries${query}`),
  );
}

type ListBody = {
  data: { id: string; status: string }[];
  next_cursor: string | null;
};

async function idsOf(response: Response) {
  return ((await response.json()) as ListBody).data.map(({ id }) => id);
}

async function codeOf(response: Response) {
  return ((await response.json()) as { code: string }).code;
}

beforeEach(() => {
  resetApiV2Doubles();
  seedToken(["webhooks:read"]);
  fakeWebhookEndpointTable([
    webhookEndpointRow("mine"),
    webhookEndpointRow("theirs", { organizationId: "organization_2" }),
  ]);
  fakeWebhookDeliveryTable([
    webhookDeliveryRow("d_old", {
      endpointId: "mine",
      createdAt: "2026-12-03T08:00:00.000Z",
      completedAt: "2026-12-03T08:00:01.000Z",
    }),
    webhookDeliveryRow("d_failed", {
      endpointId: "mine",
      status: "failed",
      type: "comment.created",
      stopReason: "payload_deleted",
      createdAt: "2026-12-03T09:00:00.000Z",
      completedAt: "2026-12-03T09:30:00.000Z",
      attempts: [
        {
          id: "a1",
          attemptedAt: new Date("2026-12-03T09:00:01.000Z"),
          durationMs: 80,
          responseStatus: 500,
          failureReason: null,
          responseBody: "boom",
          requestHeaders: {},
          isManual: false,
        },
      ],
    }),
    webhookDeliveryRow("d_retrying", {
      endpointId: "mine",
      status: "retrying",
      nextAttemptAt: "2026-12-03T11:00:00.000Z",
      createdAt: "2026-12-03T10:00:00.000Z",
    }),
    webhookDeliveryRow("d_theirs", { endpointId: "theirs" }),
  ]);
});

describe("GET /api/v2/webhook_endpoints/{id}/deliveries", () => {
  it("lists the endpoint's Deliveries newest first, in the v2 conventions", async () => {
    const response = await list("mine");

    expect(response.status).toBe(200);
    const body = (await response.json()) as ListBody;
    expect(body.data.map(({ id }) => id)).toEqual([
      "d_retrying",
      "d_failed",
      "d_old",
    ]);
    expect(body.data[1]).toEqual({
      id: "d_failed",
      webhook_endpoint_id: "mine",
      event: { id: "evt_d_failed", type: "comment.created" },
      status: "failed",
      test: false,
      attempt_count: 1,
      stop_reason: "payload_deleted",
      next_attempt_at: null,
      completed_at: "2026-12-03T09:30:00.000Z",
      created_at: "2026-12-03T09:00:00.000Z",
    });
    expect(body.data[0]).toMatchObject({
      next_attempt_at: "2026-12-03T11:00:00.000Z",
    });
    expect(body.next_cursor).toBeNull();
  });

  it("sorts oldest first with sort=created_at", async () => {
    expect(await idsOf(await list("mine", "?sort=created_at"))).toEqual([
      "d_old",
      "d_failed",
      "d_retrying",
    ]);
  });

  it("filters by one or several statuses", async () => {
    expect(await idsOf(await list("mine", "?status=failed"))).toEqual([
      "d_failed",
    ]);
    expect(await idsOf(await list("mine", "?status=failed,retrying"))).toEqual([
      "d_retrying",
      "d_failed",
    ]);
  });

  it("pages with next_cursor", async () => {
    const first = (await (await list("mine", "?limit=2")).json()) as ListBody;
    expect(first.data.map(({ id }) => id)).toEqual(["d_retrying", "d_failed"]);
    expect(first.next_cursor).not.toBeNull();

    const second = await list(
      "mine",
      `?limit=2&cursor=${first.next_cursor ?? ""}`,
    );
    expect(await idsOf(second)).toEqual(["d_old"]);
  });

  it("refuses a cursor sent with another status filter", async () => {
    const first = (await (await list("mine", "?limit=1")).json()) as ListBody;

    const response = await list(
      "mine",
      `?limit=1&status=failed&cursor=${first.next_cursor ?? ""}`,
    );

    expect(response.status).toBe(400);
    expect(await codeOf(response)).toBe("invalid_cursor");
  });

  it("refuses an unknown status", async () => {
    const response = await list("mine", "?status=lost");

    expect(response.status).toBe(400);
    expect(await codeOf(response)).toBe("validation_failed");
  });

  it("works on a Plan without webhooks and with the encryption key missing", async () => {
    // No subscription row: the Organization is on the Free Plan.
    vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "");

    expect((await list("mine")).status).toBe(200);
  });

  it.each([
    ["of another Organization", "theirs"],
    ["that does not exist", "missing"],
  ])("answers 404 for an endpoint %s", async (_, id) => {
    const response = await list(id);

    expect(response.status).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
    expect(apiV2Prisma.webhookDelivery.findMany).not.toHaveBeenCalled();
  });

  it("answers 403 insufficient_scope without webhooks:read", async () => {
    seedToken(["feedbacks:read"]);

    const response = await list("mine");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("insufficient_scope");
  });

  it("answers 403 full_project_coverage_required for a restricted token", async () => {
    seedToken(["webhooks:read"], [PROJECT_ID]);

    const response = await list("mine");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("full_project_coverage_required");
  });
});
