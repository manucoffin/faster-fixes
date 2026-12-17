import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";
import type { WebhookManager } from "../_types/webhook-manager";
import { inMemoryWebhookDeliveryStore } from "./_in-memory-webhook-delivery-store";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import { listWebhookDeliveryPage } from "./list-webhook-delivery-page";

const NOW = new Date("2026-12-04T12:00:00Z");
const MINUTE = 60 * 1000;

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
];

const token = (
  overrides: Partial<{
    organizationId: string;
    coversEveryProject: boolean;
  }> = {},
): WebhookManager => ({
  apiToken: {
    id: "token_1",
    name: "Release bot",
    organizationId: "org_1",
    coversEveryProject: true,
    ...overrides,
  },
});

type Fixture = NonNullable<Parameters<typeof inMemoryWebhookDeliveryStore>[0]>;
type FixtureDelivery = NonNullable<Fixture["deliveries"]>[number];

function delivery(
  id: string,
  minutesAgo: number,
  overrides: Partial<FixtureDelivery> = {},
): FixtureDelivery {
  return {
    id,
    webhookEventId: `event_${id}`,
    endpointId: "endpoint_log",
    status: "succeeded",
    isTest: false,
    nextAttemptAt: null,
    stopReason: null,
    completedAt: null,
    createdAt: new Date(NOW.getTime() - minutesAgo * MINUTE),
    ...overrides,
  };
}

function page(
  manager: WebhookManager,
  {
    deliveries = [],
    endpointId = "endpoint_log",
    statuses = null,
    direction = "desc",
    after = null,
    limit = 50,
  }: {
    deliveries?: FixtureDelivery[];
    endpointId?: string;
    statuses?: Parameters<typeof listWebhookDeliveryPage>[0]["statuses"];
    direction?: "asc" | "desc";
    after?: { value: Date; id: string } | null;
    limit?: number;
  } = {},
) {
  const { store: endpointStore } = inMemoryWebhookEndpointStore({
    members,
    endpoints: [
      buildStoredWebhookEndpoint({ id: "endpoint_log" }),
      buildStoredWebhookEndpoint({
        id: "endpoint_other_org",
        organizationId: "org_2",
      }),
    ],
  });
  const { logStore } = inMemoryWebhookDeliveryStore({
    deliveries,
    events: deliveries.map(({ id }) => ({
      id: `event_${id}`,
      publicId: `evt_${id}`,
      snapshots: { 1: {} },
      feedbackId: null,
      projectId: null,
      type: "comment.created",
    })),
    attempts: [
      {
        deliveryId: "d1",
        attemptedAt: NOW,
        durationMs: 120,
        responseStatus: 500,
        failureReason: null,
        responseBody: null,
        requestHeaders: {},
        isManual: false,
      },
    ],
  });
  return listWebhookDeliveryPage(
    { endpointId, statuses, direction, after, limit, ...manager },
    { endpointStore, logStore },
  );
}

describe("listWebhookDeliveryPage", () => {
  it.each<[string, WebhookManager]>([
    ["an owner", { userId: "owner_1" }],
    ["a token covering every Project", token()],
  ])("lets %s read the endpoint's Deliveries", async (_, manager) => {
    const result = await page(manager, {
      deliveries: [
        delivery("d1", 10, { status: "retrying", nextAttemptAt: NOW }),
        delivery("elsewhere", 5, { endpointId: "endpoint_other_org" }),
      ],
    });

    expect(result).toEqual({
      endpointId: "endpoint_log",
      items: [
        {
          id: "d1",
          status: "retrying",
          isTest: false,
          webhookEvent: { publicId: "evt_d1", type: "comment.created" },
          attemptCount: 1,
          stopReason: null,
          nextAttemptAt: NOW,
          completedAt: null,
          createdAt: new Date(NOW.getTime() - 10 * MINUTE),
        },
      ],
      next: null,
    });
  });

  it("refuses a member of the endpoint's Organization", async () => {
    await expect(page({ userId: "member_1" })).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
  });

  it("refuses a token restricted to some Projects", async () => {
    await expect(
      page(token({ coversEveryProject: false })),
    ).rejects.toBeInstanceOf(WebhooksCoverageRequiredError);
  });

  it.each<[string, WebhookManager, string]>([
    [
      "a token of another Organization",
      token({ organizationId: "org_2" }),
      "endpoint_log",
    ],
    ["an endpoint of another Organization", token(), "endpoint_other_org"],
    ["an unknown endpoint", token(), "missing"],
  ])("answers %s as not found", async (_, manager, endpointId) => {
    await expect(page(manager, { endpointId })).rejects.toThrow(
      new NotFoundError("Endpoint not found."),
    );
  });

  it("pages newest first and resumes after the last item", async () => {
    const deliveries = [
      delivery("old", 30),
      delivery("new", 1),
      delivery("mid", 10),
    ];

    const first = await page(token(), { deliveries, limit: 2 });
    expect(first.items.map(({ id }) => id)).toEqual(["new", "mid"]);
    expect(first.next).toEqual({
      value: new Date(NOW.getTime() - 10 * MINUTE),
      id: "mid",
    });

    const second = await page(token(), {
      deliveries,
      limit: 2,
      after: first.next,
    });
    expect(second.items.map(({ id }) => id)).toEqual(["old"]);
    expect(second.next).toBeNull();
  });

  it("pages oldest first when asked", async () => {
    const result = await page(token(), {
      deliveries: [delivery("old", 30), delivery("new", 1)],
      direction: "asc",
    });

    expect(result.items.map(({ id }) => id)).toEqual(["old", "new"]);
  });

  it("keeps only the statuses asked for", async () => {
    const result = await page(token(), {
      deliveries: [
        delivery("ok", 1),
        delivery("failed", 2, { status: "failed" }),
        delivery("retrying", 3, { status: "retrying" }),
      ],
      statuses: ["failed", "retrying"],
    });

    expect(result.items.map(({ id }) => id)).toEqual(["failed", "retrying"]);
  });
});
