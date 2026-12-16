import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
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

type ListBody = {
  data: Record<string, unknown>[];
  next_cursor: string | null;
};

function list(query = "") {
  return apiV2App.request(apiV2Request(`/webhook_endpoints${query}`));
}

beforeEach(() => {
  resetApiV2Doubles();
  seedToken(["webhooks:read"]);
  fakeWebhookEndpointTable([
    webhookEndpointRow("every_project", {
      createdAt: "2026-12-01T09:00:00.000Z",
    }),
    webhookEndpointRow("chosen", {
      projects: [{ id: PROJECT_ID, name: "Storefront" }],
      failingSince: "2026-12-09T09:00:00.000Z",
      createdAt: "2026-12-02T09:00:00.000Z",
      updatedAt: "2026-12-10T09:00:00.000Z",
    }),
    webhookEndpointRow("emptied", {
      projects: [],
      payloadVersion: 1,
      disabledAt: "2026-12-05T09:00:00.000Z",
      disabledCause: "member",
      createdAt: "2026-12-03T09:00:00.000Z",
    }),
    webhookEndpointRow("elsewhere", { organizationId: "organization_2" }),
  ]);
});

describe("GET /api/v2/webhook_endpoints", () => {
  it("lists the Organization's endpoints, newest first, Disabled ones included", async () => {
    const response = await list();

    expect(response.status).toBe(200);
    const body = (await response.json()) as ListBody;
    expect(body.data.map((endpoint) => endpoint.id)).toEqual([
      "emptied",
      "chosen",
      "every_project",
    ]);
    expect(body.next_cursor).toBeNull();
  });

  it("returns each endpoint in the v2 conventions, and no secret", async () => {
    const body = (await (await list()).json()) as ListBody;

    expect(body.data).toEqual([
      {
        id: "emptied",
        url: "https://hooks.example.com/emptied",
        description: null,
        event_types: ["feedback.created", "comment.created"],
        projects: [],
        payload_version: 1,
        disabled: true,
        disabled_reason: "manual",
        disabled_at: "2026-12-05T09:00:00.000Z",
        failing_since: null,
        created_at: "2026-12-03T09:00:00.000Z",
        updated_at: "2026-12-03T09:00:00.000Z",
      },
      {
        id: "chosen",
        url: "https://hooks.example.com/chosen",
        description: null,
        event_types: ["feedback.created", "comment.created"],
        projects: [PROJECT_ID],
        payload_version: 2,
        disabled: false,
        disabled_reason: null,
        disabled_at: null,
        failing_since: "2026-12-09T09:00:00.000Z",
        created_at: "2026-12-02T09:00:00.000Z",
        updated_at: "2026-12-10T09:00:00.000Z",
      },
      expect.objectContaining({ id: "every_project", projects: null }),
    ]);
    expect(apiV2Prisma.webhookSigningSecret.findMany).not.toHaveBeenCalled();
  });

  it("pages by updated_at without skipping or repeating an endpoint", async () => {
    const first = (await (
      await list("?sort=-updated_at&limit=2")
    ).json()) as ListBody;
    const second = (await (
      await list(`?sort=-updated_at&limit=2&cursor=${first.next_cursor}`)
    ).json()) as ListBody;

    expect(
      [...first.data, ...second.data].map((endpoint) => endpoint.id),
    ).toEqual(["chosen", "emptied", "every_project"]);
    expect(second.next_cursor).toBeNull();
  });

  it("answers invalid_cursor for a cursor sent with another sort", async () => {
    const first = (await (await list("?limit=1")).json()) as ListBody;

    const response = await list(`?sort=created_at&cursor=${first.next_cursor}`);

    expect(response.status).toBe(400);
    expect(((await response.json()) as { code: string }).code).toBe(
      "invalid_cursor",
    );
  });

  it("refuses an unknown filter", async () => {
    expect((await list("?disabled=true")).status).toBe(400);
  });

  it("works on a Plan without webhooks and with the encryption key missing", async () => {
    // No subscription row: the Organization is on the Free Plan.
    vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "");

    expect((await list()).status).toBe(200);
  });

  it("answers 403 insufficient_scope without webhooks:read", async () => {
    seedToken(["webhooks:write"]);

    const response = await list();

    expect(response.status).toBe(403);
    expect(((await response.json()) as { code: string }).code).toBe(
      "insufficient_scope",
    );
  });

  it("answers 403 full_project_coverage_required to a restricted token", async () => {
    seedToken(["webhooks:read"], [PROJECT_ID]);

    const response = await list();

    expect(response.status).toBe(403);
    expect(((await response.json()) as { code: string }).code).toBe(
      "full_project_coverage_required",
    );
    expect(apiV2Prisma.webhookEndpoint.findMany).not.toHaveBeenCalled();
  });
});
