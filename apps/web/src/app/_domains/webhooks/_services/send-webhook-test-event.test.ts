import {
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { Webhook } from "standardwebhooks";
import {
  WebhookEventTypeRefusedError,
  WebhookTestEventTypeNotRegisteredError,
} from "../_helpers/webhook-refusal-errors";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildTestWebhookEventInput } from "../_helpers/build-test-webhook-event-input";
import { buildTestWebhookEventVersion2Input } from "../_helpers/build-test-webhook-event-version-2-input";
import { buildWebhookEventPayload } from "../_helpers/build-webhook-event-payload";
import { buildWebhookEventPayloadVersion2 } from "../_helpers/build-webhook-event-payload-version-2";
import { generateSigningSecret } from "../_helpers/generate-signing-secret";
import type { WebhookEventType } from "../_types/webhook-event-type";
import type { WebhookManager } from "../_types/webhook-manager";
import { inMemoryWebhookDeliveryStore } from "./_in-memory-webhook-delivery-store";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import type { WebhookEndpointEmail } from "./request-webhook-endpoint-email";
import type {
  SendWebhookAttemptOutput,
  sendWebhookAttempt,
} from "./send-webhook-attempt";
import { sendWebhookTestEvent } from "./send-webhook-test-event";

const NOW = new Date(Date.UTC(2026, 11, 4, 12));
const DAY = 24 * 60 * 60 * 1000;
const SECRET = generateSigningSecret();
const TEST_ID = "evt_test_0123456789abcdef0123456789abcdef";
const BASE_URL = "https://app.example.test";

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];

const success: SendWebhookAttemptOutput = {
  kind: "response",
  isSuccess: true,
  statusCode: 204,
  durationMs: 120,
  responseExcerpt: "ok",
};
const serverError: SendWebhookAttemptOutput = {
  kind: "response",
  isSuccess: false,
  statusCode: 500,
  durationMs: 80,
  responseExcerpt: "boom",
};
const timeout: SendWebhookAttemptOutput = {
  kind: "failure",
  isSuccess: false,
  reason: "timeout",
  durationMs: 10_000,
};

function setup({
  disabledAt = null,
  failingSince = null,
  hasWebhooksFeature = true,
  isConfigured = true,
  answer = success,
  payloadVersion = 1,
  eventTypes = ["feedback.created"],
}: {
  eventTypes?: string[];
  disabledAt?: Date | null;
  failingSince?: Date | null;
  hasWebhooksFeature?: boolean;
  isConfigured?: boolean;
  answer?: SendWebhookAttemptOutput;
  payloadVersion?: number;
} = {}) {
  const endpoint = {
    id: "endpoint_1",
    url: "https://example.com/hooks",
    disabledAt,
    failingSince,
    payloadVersion,
  };
  const { store: endpointStore } = inMemoryWebhookEndpointStore({
    members,
    endpoints: [
      buildStoredWebhookEndpoint({
        ...endpoint,
        organizationId: "org_1",
        eventTypes,
      }),
    ],
  });
  const deliveries = inMemoryWebhookDeliveryStore({
    endpoints: [endpoint],
    signingSecrets: [
      {
        id: "secret_1",
        endpointId: "endpoint_1",
        secretEncrypted: `encrypted:${SECRET}`,
        createdAt: new Date(NOW.getTime() - 2 * DAY),
        expiresAt: null,
      },
    ],
  });
  const send = vi.fn<typeof sendWebhookAttempt>(() => Promise.resolve(answer));
  const requestEmail = vi.fn<
    (email: WebhookEndpointEmail, endpointId: string) => Promise<void>
  >(() => Promise.resolve());

  const run = (
    options: {
      userId?: string;
      /** `feedback.created` when absent; `undefined` sends none. */
      type?: WebhookEventType | undefined;
      manager?: WebhookManager;
    } = {},
  ) =>
    sendWebhookTestEvent(
      {
        endpointId: "endpoint_1",
        type: "type" in options ? options.type : "feedback.created",
        ...(options.manager ?? { userId: options.userId ?? "owner_1" }),
      },
      {
        endpointStore,
        testEventStore: deliveries.testEventStore,
        now: () => NOW,
        hasWebhooksFeature: () => Promise.resolve(hasWebhooksFeature),
        isConfigured,
        generateId: () => TEST_ID,
        baseUrl: BASE_URL,
        attempt: {
          store: deliveries.store,
          send,
          readSigningSecret: (encrypted) =>
            encrypted.replace(/^encrypted:/, ""),
          policy: { isCloud: true, allowedRanges: [] },
          requestEmail,
        },
      },
    );

  return { ...deliveries, send, requestEmail, run };
}

function expectNothingStored(t: ReturnType<typeof setup>) {
  expect(t.events).toEqual([]);
  expect(t.deliveries).toEqual([]);
  expect(t.attempts).toEqual([]);
  expect(t.send).not.toHaveBeenCalled();
}

describe("sendWebhookTestEvent", () => {
  // The signature check reads the clock.
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["owner_1", "admin_1"])(
    "lets %s send a test event",
    async (userId) => {
      const t = setup();

      await expect(t.run({ userId })).resolves.toMatchObject({
        statusCode: 204,
      });
    },
  );

  it("refuses a member and stores nothing", async () => {
    const t = setup();

    await expect(t.run({ userId: "member_1" })).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expectNothingStored(t);
  });

  it("answers an owner of another Organization as not found", async () => {
    const t = setup();

    await expect(t.run({ userId: "owner_2" })).rejects.toThrow(
      new NotFoundError("Endpoint not found."),
    );
    expectNothingStored(t);
  });

  it("refuses a Plan without webhooks and stores nothing", async () => {
    const t = setup({ hasWebhooksFeature: false });

    await expect(t.run()).rejects.toThrow(ForbiddenError);
    expectNothingStored(t);
  });

  it("refuses an instance with no encryption key and stores nothing", async () => {
    const t = setup({ isConfigured: false });

    await expect(t.run()).rejects.toThrow(PreconditionFailedError);
    expectNothingStored(t);
  });

  it("stores a test Webhook event about no Feedback and no Project, with one test Delivery and one Attempt", async () => {
    const t = setup();

    const result = await t.run();

    expect(t.events).toEqual([
      expect.objectContaining({
        publicId: TEST_ID,
        type: "feedback.created",
        organizationId: "org_1",
        feedbackId: null,
        projectId: null,
      }),
    ]);
    expect(t.events[0]?.publicId.startsWith("evt_test_")).toBe(true);
    expect(t.deliveries).toEqual([
      expect.objectContaining({
        id: result.deliveryId,
        endpointId: "endpoint_1",
        isTest: true,
        status: "succeeded",
      }),
    ]);
    expect(t.attempts).toHaveLength(1);
    expect(t.attempts[0]).toMatchObject({
      deliveryId: result.deliveryId,
      isManual: false,
    });
  });

  it("generates an evt_test_ id by default", async () => {
    const t = setup();
    const { store: endpointStore } = inMemoryWebhookEndpointStore({
      members,
      endpoints: [buildStoredWebhookEndpoint({ id: "endpoint_1" })],
    });

    await sendWebhookTestEvent(
      { endpointId: "endpoint_1", type: "feedback.created", userId: "owner_1" },
      {
        endpointStore,
        testEventStore: t.testEventStore,
        hasWebhooksFeature: () => Promise.resolve(true),
        isConfigured: true,
        baseUrl: BASE_URL,
        attempt: {
          store: t.store,
          send: t.send,
          readSigningSecret: (encrypted) =>
            encrypted.replace(/^encrypted:/, ""),
          policy: { isCloud: true, allowedRanges: [] },
          requestEmail: t.requestEmail,
        },
      },
    );

    expect(t.events[0]?.publicId).toMatch(/^evt_test_[0-9a-f]{32}$/);
  });

  it("is allowed on a Disabled endpoint", async () => {
    const t = setup({ disabledAt: new Date(NOW.getTime() - DAY) });

    await expect(t.run()).resolves.toMatchObject({ statusCode: 204 });
    expect(t.send).toHaveBeenCalledOnce();
  });

  it.each([
    ["a success", success],
    ["a failure", serverError],
  ])(
    "leaves the endpoint's health untouched by %s and requests no email",
    async (_, answer) => {
      const failingSince = new Date(NOW.getTime() - 4.9 * DAY);
      const t = setup({ answer, failingSince });

      await t.run();

      expect(t.endpoints[0]).toMatchObject({
        failingSince,
        failureEmailSent: false,
        disabledAt: null,
      });
      expect(t.requestEmail).not.toHaveBeenCalled();
    },
  );

  it("accepts a type the endpoint is not registered for", async () => {
    const t = setup();

    await expect(
      t.run({ type: "feedback.status_changed" }),
    ).resolves.toMatchObject({ statusCode: 204 });
    expect(t.events[0]?.type).toBe("feedback.status_changed");
  });

  it.each(["feedback.created", "feedback.status_changed"] as const)(
    "sends the builder's output for the fictitious Feedback, signed, for %s",
    async (type) => {
      const t = setup();

      await t.run({ type });

      const expected = buildWebhookEventPayload(
        buildTestWebhookEventInput({
          type,
          id: TEST_ID,
          organizationId: "org_1",
          baseUrl: BASE_URL,
          now: NOW,
        }),
      );
      const request = t.send.mock.calls[0]?.[0];
      expect(request?.url).toBe("https://example.com/hooks");
      expect(JSON.parse(request?.body ?? "")).toEqual(
        JSON.parse(JSON.stringify(expected)),
      );
      expect(request?.headers["webhook-id"]).toBe(TEST_ID);
      expect(() =>
        new Webhook(SECRET).verify(request?.body ?? "", request?.headers ?? {}),
      ).not.toThrow();
    },
  );

  it.each([
    "feedback.created",
    "feedback.status_changed",
    "comment.created",
  ] as const)(
    "sends a version 2 endpoint the version 2 builder's output for %s, stored under version 2",
    async (type) => {
      const t = setup({ payloadVersion: 2 });

      await t.run({ type });

      const expected = buildWebhookEventPayloadVersion2(
        buildTestWebhookEventVersion2Input({
          type,
          id: TEST_ID,
          organizationId: "org_1",
          baseUrl: BASE_URL,
          now: NOW,
        }),
      );
      const request = t.send.mock.calls[0]?.[0];
      expect(JSON.parse(request?.body ?? "")).toEqual(
        JSON.parse(JSON.stringify(expected)),
      );
      expect(Object.keys(t.events[0]?.snapshots ?? {})).toEqual(["2"]);
    },
  );

  it("refuses a type outside the endpoint's Payload version and stores nothing", async () => {
    const t = setup();

    await expect(t.run({ type: "comment.created" })).rejects.toThrow(
      new WebhookEventTypeRefusedError(
        0,
        "A version 1 endpoint does not receive comment.created.",
      ),
    );
    expectNothingStored(t);
  });

  it("returns the response code and duration", async () => {
    const t = setup({ answer: serverError });

    await expect(t.run()).resolves.toEqual({
      deliveryId: "delivery_1",
      statusCode: 500,
      failureReason: null,
      durationMs: 80,
    });
  });

  it("returns the failure sentence when no response was read", async () => {
    const t = setup({ answer: timeout });

    await expect(t.run()).resolves.toEqual({
      deliveryId: "delivery_1",
      statusCode: null,
      failureReason: "Timed out: no complete response within 10 seconds.",
      durationMs: 10_000,
    });
  });

  it("sends no internal start event: the Delivery is attempted once, in the request", async () => {
    // The service takes no event sender, so the durable Delivery function
    // cannot see the test Delivery; its one Attempt is already made.
    const t = setup({ answer: serverError });

    await t.run();

    expect(t.deliveries[0]).toMatchObject({
      status: "failed",
      nextAttemptAt: null,
    });
    expect(t.send).toHaveBeenCalledOnce();
  });

  describe("for an API token", () => {
    const token = (organizationId = "org_1", coversEveryProject = true) => ({
      apiToken: {
        id: "token_1",
        name: "Release bot",
        organizationId,
        coversEveryProject,
      },
    });

    it("sends a test event of a type the endpoint is registered for", async () => {
      const t = setup({
        payloadVersion: 2,
        eventTypes: ["feedback.created", "comment.created"],
      });

      await expect(
        t.run({ type: "comment.created", manager: token() }),
      ).resolves.toMatchObject({ statusCode: 204 });
      expect(t.events[0]?.type).toBe("comment.created");
    });

    it("sends the endpoint's first registered type when none is given", async () => {
      const t = setup({
        payloadVersion: 2,
        eventTypes: ["comment.created", "feedback.created"],
      });

      await t.run({ type: undefined, manager: token() });

      expect(t.events[0]?.type).toBe("comment.created");
    });

    it("refuses a type the endpoint is not registered for and stores nothing", async () => {
      const t = setup({ payloadVersion: 2 });

      await expect(
        t.run({ type: "feedback.updated", manager: token() }),
      ).rejects.toThrow(
        new WebhookTestEventTypeNotRegisteredError("feedback.updated"),
      );
      expectNothingStored(t);
    });

    it("is allowed on a Disabled endpoint and leaves its health untouched", async () => {
      const failingSince = new Date(NOW.getTime() - 4.9 * DAY);
      const t = setup({
        disabledAt: new Date(NOW.getTime() - DAY),
        failingSince,
        answer: serverError,
      });

      await expect(t.run({ manager: token() })).resolves.toMatchObject({
        statusCode: 500,
      });
      expect(t.endpoints[0]).toMatchObject({
        failingSince,
        failureEmailSent: false,
      });
      expect(t.requestEmail).not.toHaveBeenCalled();
    });

    it("refuses a token restricted to some Projects and stores nothing", async () => {
      const t = setup();

      await expect(t.run({ manager: token("org_1", false) })).rejects.toThrow(
        WebhooksCoverageRequiredError,
      );
      expectNothingStored(t);
    });

    it("answers a token of another Organization as not found", async () => {
      const t = setup();

      await expect(t.run({ manager: token("org_2") })).rejects.toThrow(
        new NotFoundError("Endpoint not found."),
      );
      expectNothingStored(t);
    });

    it("refuses a Plan without webhooks and an instance with no encryption key", async () => {
      await expect(
        setup({ hasWebhooksFeature: false }).run({ manager: token() }),
      ).rejects.toThrow(ForbiddenError);
      await expect(
        setup({ isConfigured: false }).run({ manager: token() }),
      ).rejects.toThrow(PreconditionFailedError);
    });
  });
});
