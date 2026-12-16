import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";
import { inMemoryWebhookDeliveryStore } from "./_in-memory-webhook-delivery-store";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import { getWebhookDelivery } from "./get-webhook-delivery";

const NOW = new Date("2026-12-04T12:00:00Z");
const MINUTE = 60 * 1000;
const PAYLOAD = { id: "evt_d1", type: "feedback.created" };

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];

type Fixture = NonNullable<Parameters<typeof inMemoryWebhookDeliveryStore>[0]>;
type FixtureDelivery = NonNullable<Fixture["deliveries"]>[number];
type FixtureEvent = NonNullable<Fixture["events"]>[number];
type FixtureAttempt = NonNullable<Fixture["attempts"]>[number];

const minutesAgo = (minutes: number) =>
  new Date(NOW.getTime() - minutes * MINUTE);

function delivery(overrides: Partial<FixtureDelivery> = {}): FixtureDelivery {
  return {
    id: "d1",
    webhookEventId: "event_d1",
    endpointId: "endpoint_log",
    status: "failed",
    isTest: false,
    nextAttemptAt: null,
    stopReason: null,
    completedAt: minutesAgo(1),
    createdAt: minutesAgo(60),
    ...overrides,
  };
}

function event(overrides: Partial<FixtureEvent> = {}): FixtureEvent {
  return {
    id: "event_d1",
    publicId: "evt_d1",
    snapshots: { 1: PAYLOAD },
    feedbackId: "feedback_1",
    projectId: "project_1",
    type: "feedback.created",
    ...overrides,
  };
}

function attempt(
  minutes: number,
  overrides: Partial<FixtureAttempt> = {},
): FixtureAttempt {
  return {
    deliveryId: "d1",
    attemptedAt: minutesAgo(minutes),
    durationMs: 120,
    responseStatus: 500,
    failureReason: null,
    responseBody: "boom",
    requestHeaders: { "webhook-id": "evt_d1" },
    isManual: false,
    ...overrides,
  };
}

function get(
  userId: string,
  {
    deliveries = [delivery()],
    events = [event()],
    attempts = [],
    endpointId = "endpoint_log",
    deliveryId = "d1",
    isEndpointDisabled = false,
  }: Fixture & {
    endpointId?: string;
    deliveryId?: string;
    isEndpointDisabled?: boolean;
  } = {},
) {
  const { store: endpointStore } = inMemoryWebhookEndpointStore({
    members,
    endpoints: [
      buildStoredWebhookEndpoint({
        id: "endpoint_log",
        disabledAt: isEndpointDisabled ? minutesAgo(5) : null,
      }),
      buildStoredWebhookEndpoint({ id: "endpoint_sibling" }),
      buildStoredWebhookEndpoint({
        id: "endpoint_other_org",
        organizationId: "org_2",
      }),
    ],
  });
  const { logStore, events: storedEvents } = inMemoryWebhookDeliveryStore({
    deliveries,
    events,
    attempts,
  });
  return {
    storedEvents,
    result: getWebhookDelivery(
      { endpointId, deliveryId, userId },
      { endpointStore, logStore },
    ),
  };
}

describe("getWebhookDelivery", () => {
  it.each(["owner_1", "admin_1"])("lets %s open a Delivery", async (userId) => {
    await expect(get(userId).result).resolves.toMatchObject({ id: "d1" });
  });

  it("refuses a member of the endpoint's Organization", async () => {
    await expect(get("member_1").result).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
  });

  it("answers an endpoint of another Organization as not found", async () => {
    await expect(
      get("owner_1", { endpointId: "endpoint_other_org" }).result,
    ).rejects.toThrow(new NotFoundError("Endpoint not found."));
  });

  it.each([
    ["a Delivery of another endpoint", "endpoint_sibling", "d1"],
    ["an unknown Delivery", "endpoint_log", "missing"],
  ])("answers %s as not found", async (_, endpointId, deliveryId) => {
    await expect(
      get("owner_1", { endpointId, deliveryId }).result,
    ).rejects.toThrow(new NotFoundError("Delivery not found."));
  });

  it("returns the Webhook event, the Delivery and its Attempts in order", async () => {
    const result = await get("owner_1", {
      events: [event({ type: "feedback.status_changed" })],
      attempts: [
        attempt(2, { isManual: true, responseStatus: 204, responseBody: "" }),
        attempt(30, {
          responseStatus: null,
          failureReason: "The request timed out.",
          responseBody: null,
          durationMs: 10_000,
        }),
      ],
    }).result;

    expect(result).toMatchObject({
      id: "d1",
      status: "failed",
      isTest: false,
      createdAt: minutesAgo(60),
      completedAt: minutesAgo(1),
      stopReason: null,
      webhookEvent: { publicId: "evt_d1", type: "feedback.status_changed" },
      isPayloadDeleted: false,
      payload: PAYLOAD,
    });
    expect(result.attempts).toEqual([
      {
        id: expect.any(String),
        attemptedAt: minutesAgo(30),
        durationMs: 10_000,
        responseStatus: null,
        failureReason: "The request timed out.",
        responseBody: null,
        requestHeaders: { "webhook-id": "evt_d1" },
        isManual: false,
      },
      {
        id: expect.any(String),
        attemptedAt: minutesAgo(2),
        durationMs: 120,
        responseStatus: 204,
        failureReason: null,
        responseBody: "",
        requestHeaders: { "webhook-id": "evt_d1" },
        isManual: true,
      },
    ]);
  });

  it("gives the next Attempt and its rank while retrying, manual Attempts left out", async () => {
    const result = await get("owner_1", {
      deliveries: [
        delivery({
          status: "retrying",
          nextAttemptAt: minutesAgo(-30),
          completedAt: null,
        }),
      ],
      attempts: [attempt(50), attempt(40), attempt(10, { isManual: true })],
    }).result;

    expect(result.nextAttempt).toEqual({ at: minutesAgo(-30), rank: 3 });
  });

  it.each(["pending", "succeeded", "failed"] as const)(
    "gives no next Attempt on a %s Delivery",
    async (status) => {
      const result = await get("owner_1", {
        deliveries: [delivery({ status, nextAttemptAt: minutesAgo(-30) })],
      }).result;

      expect(result.nextAttempt).toBeNull();
    },
  );

  it("returns the stop reason", async () => {
    const result = await get("owner_1", {
      deliveries: [delivery({ stopReason: "endpoint_disabled" })],
    }).result;

    expect(result.stopReason).toBe("endpoint_disabled");
  });

  it.each([
    ["its snapshot is gone", { snapshots: {} }],
    ["its Feedback was deleted", { feedbackId: null }],
    ["its Project was deleted", { projectId: null }],
  ])(
    "marks the payload deleted when %s, without clearing anything",
    async (_, overrides) => {
      const { result, storedEvents } = get("owner_1", {
        events: [event(overrides)],
      });

      await expect(result).resolves.toMatchObject({
        isPayloadDeleted: true,
        payload: null,
        redeliveryRefusal: "payloadDeleted",
      });
      expect(storedEvents[0]?.snapshots).toEqual(
        "snapshots" in overrides ? {} : { 1: PAYLOAD },
      );
    },
  );

  it("keeps the body of a test event, which has no Feedback nor Project", async () => {
    const result = await get("owner_1", {
      deliveries: [delivery({ isTest: true })],
      events: [
        event({
          publicId: "evt_test_d1",
          feedbackId: null,
          projectId: null,
        }),
      ],
    }).result;

    expect(result).toMatchObject({ isPayloadDeleted: false, payload: PAYLOAD });
  });

  it.each(["retrying", "succeeded", "failed"] as const)(
    "lets a %s Delivery be redelivered",
    async (status) => {
      const result = await get("owner_1", {
        deliveries: [delivery({ status })],
      }).result;

      expect(result.redeliveryRefusal).toBeNull();
    },
  );

  it.each<[string, Parameters<typeof get>[1]]>([
    [
      "deliveryPending",
      { deliveries: [delivery({ status: "pending", completedAt: null })] },
    ],
    [
      "testDelivery",
      {
        deliveries: [delivery({ isTest: true })],
        events: [event({ publicId: "evt_test_d1" })],
      },
    ],
    ["payloadDeleted", { events: [event({ snapshots: {} })] }],
    ["endpointDisabled", { isEndpointDisabled: true }],
  ])("says %s when it cannot be redelivered", async (reason, fixture) => {
    const result = await get("owner_1", fixture).result;

    expect(result.redeliveryRefusal).toBe(reason);
  });
});

describe("getWebhookDelivery for an API token", () => {
  function getAs(
    apiToken: { organizationId: string; coversEveryProject: boolean },
    endpointId = "endpoint_log",
  ) {
    const { store: endpointStore } = inMemoryWebhookEndpointStore({
      members,
      endpoints: [buildStoredWebhookEndpoint({ id: "endpoint_log" })],
    });
    const { logStore } = inMemoryWebhookDeliveryStore({
      deliveries: [delivery({ status: "retrying", nextAttemptAt: NOW })],
      events: [event()],
    });
    return getWebhookDelivery(
      {
        endpointId,
        deliveryId: "d1",
        apiToken: { id: "token_1", name: "Release bot", ...apiToken },
      },
      { endpointStore, logStore },
    );
  }

  it("lets a token covering every Project open a Delivery of its Organization", async () => {
    await expect(
      getAs({ organizationId: "org_1", coversEveryProject: true }),
    ).resolves.toMatchObject({
      id: "d1",
      endpointId: "endpoint_log",
      nextAttemptAt: NOW,
      payload: PAYLOAD,
    });
  });

  it("refuses a token restricted to some Projects", async () => {
    await expect(
      getAs({ organizationId: "org_1", coversEveryProject: false }),
    ).rejects.toBeInstanceOf(WebhooksCoverageRequiredError);
  });

  it("answers a token of another Organization as not found", async () => {
    await expect(
      getAs({ organizationId: "org_2", coversEveryProject: true }),
    ).rejects.toThrow(new NotFoundError("Endpoint not found."));
  });
});
