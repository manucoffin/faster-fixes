import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import { WEBHOOK_DELIVERY_LOG_PAGE_SIZE } from "../_helpers/webhook-limits";
import { inMemoryWebhookDeliveryStore } from "./_in-memory-webhook-delivery-store";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import { listWebhookDeliveries } from "./list-webhook-deliveries";

const NOW = new Date("2026-12-04T12:00:00Z");
const MINUTE = 60 * 1000;

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];

type Fixture = NonNullable<Parameters<typeof inMemoryWebhookDeliveryStore>[0]>;

function delivery(
  id: string,
  minutesAgo: number,
  overrides: Partial<NonNullable<Fixture["deliveries"]>[number]> = {},
) {
  return {
    id,
    webhookEventId: `event_${id}`,
    endpointId: "endpoint_log",
    status: "succeeded" as const,
    isTest: false,
    nextAttemptAt: null,
    stopReason: null,
    completedAt: null,
    createdAt: new Date(NOW.getTime() - minutesAgo * MINUTE),
    ...overrides,
  };
}

function event(id: string, type = "feedback.created") {
  return {
    id: `event_${id}`,
    publicId: `evt_${id}`,
    snapshots: { 1: {} },
    feedbackId: "feedback_1",
    projectId: "project_1",
    type,
  };
}

function attempt(
  deliveryId: string,
  minutesAgo: number,
  overrides: Partial<NonNullable<Fixture["attempts"]>[number]> = {},
) {
  return {
    deliveryId,
    attemptedAt: new Date(NOW.getTime() - minutesAgo * MINUTE),
    durationMs: 120,
    responseStatus: 204,
    failureReason: null,
    responseBody: "ok",
    requestHeaders: {},
    isManual: false,
    ...overrides,
  };
}

function list(
  userId: string,
  {
    deliveries = [],
    events = deliveries.map(({ id }) => event(id)),
    attempts = [],
    endpointId = "endpoint_log",
    cursor,
  }: Fixture & { endpointId?: string; cursor?: string | null } = {},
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
    events,
    attempts,
  });
  return listWebhookDeliveries(
    { endpointId, cursor, userId },
    { endpointStore, logStore },
  );
}

describe("listWebhookDeliveries", () => {
  it.each(["owner_1", "admin_1"])("lets %s read the log", async (userId) => {
    await expect(list(userId)).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
  });

  it("refuses a member of the endpoint's Organization", async () => {
    await expect(list("member_1")).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
  });

  it.each([
    ["an owner of another Organization", "owner_2", "endpoint_log"],
    ["an endpoint of another Organization", "owner_1", "endpoint_other_org"],
    ["an unknown endpoint", "owner_1", "missing"],
  ])("answers %s as not found", async (_, userId, endpointId) => {
    await expect(list(userId, { endpointId })).rejects.toThrow(
      new NotFoundError("Endpoint not found."),
    );
  });

  it("needs neither the webhooks Plan feature nor the encryption key", async () => {
    // The service takes no Plan read and no key flag: the log is readable on
    // every Plan and on an instance with no key.
    const result = await list("owner_1", {
      deliveries: [delivery("d1", 1)],
    });

    expect(result.items.map(({ id }) => id)).toEqual(["d1"]);
  });

  it("lists the endpoint's own Deliveries only, newest first", async () => {
    const result = await list("owner_1", {
      deliveries: [
        delivery("older", 30),
        delivery("newest", 1),
        delivery("middle", 10),
        delivery("elsewhere", 5, { endpointId: "endpoint_other_org" }),
      ],
    });

    expect(result.items.map(({ id }) => id)).toEqual([
      "newest",
      "middle",
      "older",
    ]);
  });

  it("pages the log by cursor, a page size at a time", async () => {
    const id = (index: number) => `d${String(index).padStart(3, "0")}`;
    const deliveries = Array.from(
      { length: WEBHOOK_DELIVERY_LOG_PAGE_SIZE + 3 },
      (_, index) => delivery(id(index), index),
    );

    const first = await list("owner_1", { deliveries });
    expect(first.items).toHaveLength(WEBHOOK_DELIVERY_LOG_PAGE_SIZE);
    expect(first.items[0]?.id).toBe("d000");
    expect(first.nextCursor).toBe(first.items.at(-1)?.id);

    const second = await list("owner_1", {
      deliveries,
      cursor: first.nextCursor,
    });
    expect(second.items.map((item) => item.id)).toEqual([
      id(WEBHOOK_DELIVERY_LOG_PAGE_SIZE),
      id(WEBHOOK_DELIVERY_LOG_PAGE_SIZE + 1),
      id(WEBHOOK_DELIVERY_LOG_PAGE_SIZE + 2),
    ]);
    expect(second.nextCursor).toBeNull();
  });

  it("has no next page when the log fills exactly one page", async () => {
    const deliveries = Array.from(
      { length: WEBHOOK_DELIVERY_LOG_PAGE_SIZE },
      (_, index) => delivery(`d${index}`, index),
    );

    const result = await list("owner_1", { deliveries });

    expect(result.items).toHaveLength(WEBHOOK_DELIVERY_LOG_PAGE_SIZE);
    expect(result.nextCursor).toBeNull();
  });

  it("returns what a row shows", async () => {
    const result = await list("owner_1", {
      deliveries: [delivery("d1", 5, { status: "retrying", isTest: true })],
      events: [event("d1", "feedback.status_changed")],
      attempts: [attempt("d1", 4, { responseStatus: 500, durationMs: 80 })],
    });

    expect(result.items).toEqual([
      {
        id: "d1",
        status: "retrying",
        isTest: true,
        eventType: "feedback.status_changed",
        createdAt: new Date(NOW.getTime() - 5 * MINUTE),
        attemptCount: 1,
        lastAttempt: { responseStatus: 500, durationMs: 80 },
      },
    ]);
  });

  it("counts manual Attempts and reads the most recent one", async () => {
    const result = await list("owner_1", {
      deliveries: [delivery("d1", 60)],
      attempts: [
        attempt("d1", 59, { responseStatus: 500, durationMs: 80 }),
        attempt("d1", 2, { isManual: true, durationMs: 45 }),
        attempt("d1", 30, { responseStatus: 502, durationMs: 90 }),
      ],
    });

    expect(result.items[0]).toMatchObject({
      attemptCount: 3,
      lastAttempt: { responseStatus: 204, durationMs: 45 },
    });
  });

  it("reads no response code when the last Attempt read no response", async () => {
    const result = await list("owner_1", {
      deliveries: [delivery("d1", 60, { status: "retrying" })],
      attempts: [
        attempt("d1", 59, {
          responseStatus: null,
          failureReason: "The request timed out.",
          durationMs: 10_000,
        }),
      ],
    });

    expect(result.items[0]?.lastAttempt).toEqual({
      responseStatus: null,
      durationMs: 10_000,
    });
  });

  it("gives a pending Delivery no Attempt and no response", async () => {
    const result = await list("owner_1", {
      deliveries: [delivery("d1", 0, { status: "pending" })],
    });

    expect(result.items[0]).toMatchObject({
      status: "pending",
      attemptCount: 0,
      lastAttempt: null,
    });
  });
});
