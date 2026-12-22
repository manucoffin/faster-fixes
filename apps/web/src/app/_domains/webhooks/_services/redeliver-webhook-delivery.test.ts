import {
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { generateSigningSecret } from "../_helpers/generate-signing-secret";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";
import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type { WebhookManager } from "../_types/webhook-manager";
import { inMemoryWebhookDeliveryStore } from "./_in-memory-webhook-delivery-store";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import { redeliverWebhookDelivery } from "./redeliver-webhook-delivery";
import type { WebhookEndpointEmail } from "./request-webhook-endpoint-email";
import type {
  SendWebhookAttemptOutput,
  sendWebhookAttempt,
} from "./send-webhook-attempt";
import { WebhookAttemptSigningError } from "./webhook-attempt-signing-error";
import { WebhookRedeliveryRefusedError } from "../_helpers/webhook-redelivery-refused-error";

const NOW = new Date(Date.UTC(2026, 11, 4, 12));
const HOUR = 60 * 60 * 1000;
const SECRET = generateSigningSecret();
const PAYLOAD = { id: "evt_abc", type: "feedback.created", data: {} };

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

function automaticAttempt(index: number) {
  return {
    deliveryId: "delivery_1",
    attemptedAt: new Date(NOW.getTime() - (10 - index) * HOUR),
    durationMs: 50,
    responseStatus: 500,
    failureReason: null,
    responseBody: null,
    requestHeaders: {},
    isManual: false,
  };
}

function setup({
  status = "failed",
  isTest = false,
  disabledAt = null,
  payload = PAYLOAD,
  feedbackId = "feedback_1",
  hasWebhooksFeature = true,
  isConfigured = true,
  answer = success,
  hasSecret = true,
}: {
  status?: WebhookDeliveryStatus;
  isTest?: boolean;
  disabledAt?: Date | null;
  payload?: unknown;
  feedbackId?: string | null;
  hasWebhooksFeature?: boolean;
  isConfigured?: boolean;
  answer?: SendWebhookAttemptOutput;
  hasSecret?: boolean;
} = {}) {
  const endpoints = [
    { id: "endpoint_1", organizationId: "org_1", disabledAt },
    { id: "endpoint_2", organizationId: "org_1", disabledAt: null },
    { id: "endpoint_3", organizationId: "org_2", disabledAt: null },
  ];
  const { store: endpointStore } = inMemoryWebhookEndpointStore({
    members,
    endpoints: endpoints.map((endpoint) =>
      buildStoredWebhookEndpoint({
        ...endpoint,
        url: "https://example.com/hooks",
      }),
    ),
  });
  const isUnderWay = status === "pending" || status === "retrying";
  const deliveries = inMemoryWebhookDeliveryStore({
    endpoints: endpoints.map(({ id, disabledAt: disabled }) => ({
      id,
      url: "https://example.com/hooks",
      disabledAt: disabled,
    })),
    signingSecrets: hasSecret
      ? [
          {
            id: "secret_1",
            endpointId: "endpoint_1",
            secretEncrypted: `encrypted:${SECRET}`,
            createdAt: new Date(NOW.getTime() - 48 * HOUR),
            expiresAt: null,
          },
        ]
      : [],
    events: [
      {
        id: "event_1",
        publicId: "evt_abc",
        snapshots: payload === null ? {} : { 1: payload },
        feedbackId,
        projectId: "project_1",
      },
    ],
    deliveries: [
      {
        id: "delivery_1",
        webhookEventId: "event_1",
        endpointId: "endpoint_1",
        status,
        isTest,
        nextAttemptAt:
          status === "retrying" ? new Date(NOW.getTime() + HOUR) : null,
        stopReason: null,
        completedAt: isUnderWay ? null : new Date(NOW.getTime() - HOUR),
      },
      {
        id: "delivery_other",
        webhookEventId: "event_1",
        endpointId: "endpoint_2",
        status: "failed",
        isTest: false,
        nextAttemptAt: null,
        stopReason: null,
        completedAt: new Date(NOW.getTime() - HOUR),
      },
    ],
    attempts: status === "pending" ? [] : [automaticAttempt(1)],
  });
  const send = vi.fn<typeof sendWebhookAttempt>(() => Promise.resolve(answer));
  const requestEmail = vi.fn<
    (email: WebhookEndpointEmail, endpointId: string) => Promise<void>
  >(() => Promise.resolve());
  const initialAttempts = deliveries.attempts.length;

  const run = ({
    userId = "owner_1",
    endpointId = "endpoint_1",
    deliveryId = "delivery_1",
    manager = { userId },
  }: {
    userId?: string;
    endpointId?: string;
    deliveryId?: string;
    manager?: WebhookManager;
  } = {}) =>
    redeliverWebhookDelivery(
      { endpointId, deliveryId, ...manager },
      {
        endpointStore,
        deliveryStore: deliveries.store,
        now: () => NOW,
        hasWebhooksFeature: () => Promise.resolve(hasWebhooksFeature),
        isConfigured,
        attempt: {
          send,
          readSigningSecret: (encrypted) =>
            encrypted.replace(/^encrypted:/, ""),
          policy: { isCloud: true, allowedRanges: [] },
          requestEmail,
        },
      },
    );

  return {
    ...deliveries,
    send,
    run,
    newAttempts: () => deliveries.attempts.slice(initialAttempts),
    delivery: () => deliveries.deliveries[0],
  };
}

function expectNothingSent(t: ReturnType<typeof setup>) {
  expect(t.send).not.toHaveBeenCalled();
  expect(t.newAttempts()).toEqual([]);
}

describe("redeliverWebhookDelivery", () => {
  describe("access", () => {
    it.each(["owner_1", "admin_1"])("lets %s redeliver", async (userId) => {
      const t = setup();

      await t.run({ userId });

      expect(t.send).toHaveBeenCalledOnce();
    });

    it("refuses a member and sends nothing", async () => {
      const t = setup();

      await expect(t.run({ userId: "member_1" })).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      expectNothingSent(t);
    });

    it("answers not found for another Organization's endpoint", async () => {
      const t = setup();

      await expect(t.run({ userId: "owner_2" })).rejects.toBeInstanceOf(
        NotFoundError,
      );
      expectNothingSent(t);
    });

    it("refuses a Plan without webhooks and sends nothing", async () => {
      const t = setup({ hasWebhooksFeature: false });

      await expect(t.run()).rejects.toBeInstanceOf(ForbiddenError);
      expectNothingSent(t);
    });

    it("refuses an instance with no encryption key and sends nothing", async () => {
      const t = setup({ isConfigured: false });

      await expect(t.run()).rejects.toBeInstanceOf(PreconditionFailedError);
      expectNothingSent(t);
    });

    it("answers not found for a Delivery of another endpoint", async () => {
      const t = setup();

      await expect(
        t.run({ deliveryId: "delivery_other" }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expectNothingSent(t);
    });

    it("answers not found for a Delivery that does not exist", async () => {
      const t = setup();

      await expect(t.run({ deliveryId: "gone" })).rejects.toBeInstanceOf(
        NotFoundError,
      );
      expectNothingSent(t);
    });

    it("answers not found when the Delivery is addressed with another endpoint of the Organization", async () => {
      const t = setup();

      await expect(t.run({ endpointId: "endpoint_2" })).rejects.toBeInstanceOf(
        NotFoundError,
      );
      expectNothingSent(t);
    });
  });

  describe("sending", () => {
    it.each(["failed", "retrying", "succeeded"] as const)(
      "adds one manual Attempt to a %s Delivery",
      async (status) => {
        const t = setup({ status, answer: serverError });

        await t.run();

        expect(t.send).toHaveBeenCalledOnce();
        expect(t.newAttempts()).toEqual([
          expect.objectContaining({
            deliveryId: "delivery_1",
            responseStatus: 500,
            isManual: true,
          }),
        ]);
      },
    );

    it("returns the response code, the duration and the Delivery's status afterwards", async () => {
      const t = setup({ status: "retrying" });

      await expect(t.run()).resolves.toEqual({
        statusCode: 204,
        failureReason: null,
        durationMs: 120,
        deliveryStatus: "succeeded",
      });
      expect(t.delivery()).toMatchObject({ status: "succeeded" });
    });

    it("returns the failure sentence when no response was read", async () => {
      const t = setup({ answer: timeout });

      await expect(t.run()).resolves.toEqual({
        statusCode: null,
        failureReason: "Timed out: no complete response within 10 seconds.",
        durationMs: 10_000,
        deliveryStatus: "failed",
      });
    });

    it("leaves a retrying Delivery on its schedule after a failure", async () => {
      const t = setup({ status: "retrying", answer: serverError });

      await expect(t.run()).resolves.toMatchObject({
        deliveryStatus: "retrying",
      });
    });

    it("surfaces an Attempt that cannot be signed as an error and records nothing", async () => {
      const t = setup({ hasSecret: false });

      await expect(t.run()).rejects.toBeInstanceOf(WebhookAttemptSigningError);
      expectNothingSent(t);
    });
  });

  describe("refusals", () => {
    it.each([
      ["deliveryPending", { status: "pending" as const }],
      ["testDelivery", { isTest: true }],
      ["payloadDeleted", { payload: null }],
      ["payloadDeleted", { feedbackId: null }],
      ["endpointDisabled", { disabledAt: new Date(NOW.getTime() - HOUR) }],
    ])("refuses with %s and records nothing", async (reason, options) => {
      const t = setup(options);

      const error = await t.run().catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(WebhookRedeliveryRefusedError);
      expect(error).toMatchObject({
        reason,
        message: expect.stringMatching(/\.$/),
      });
      expectNothingSent(t);
    });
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

    it("sends the same event again as one manual Attempt", async () => {
      const t = setup({ answer: serverError });

      await expect(t.run({ manager: token() })).resolves.toMatchObject({
        statusCode: 500,
        deliveryStatus: "failed",
      });
      const request = t.send.mock.calls[0]?.[0];
      expect(JSON.parse(request?.body ?? "")).toEqual(PAYLOAD);
      expect(request?.headers["webhook-id"]).toBe("evt_abc");
      expect(t.newAttempts()).toEqual([
        expect.objectContaining({ isManual: true }),
      ]);
    });

    it("refuses a token restricted to some Projects and sends nothing", async () => {
      const t = setup();

      await expect(
        t.run({ manager: token("org_1", false) }),
      ).rejects.toBeInstanceOf(WebhooksCoverageRequiredError);
      expectNothingSent(t);
    });

    it("answers a token of another Organization as not found", async () => {
      const t = setup();

      await expect(t.run({ manager: token("org_2") })).rejects.toBeInstanceOf(
        NotFoundError,
      );
      expectNothingSent(t);
    });

    it("refuses a Plan without webhooks and an instance with no encryption key", async () => {
      await expect(
        setup({ hasWebhooksFeature: false }).run({ manager: token() }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(
        setup({ isConfigured: false }).run({ manager: token() }),
      ).rejects.toBeInstanceOf(PreconditionFailedError);
    });

    it("refuses a Delivery of a Disabled endpoint and sends nothing", async () => {
      const t = setup({ disabledAt: new Date(NOW.getTime() - HOUR) });

      await expect(t.run({ manager: token() })).rejects.toMatchObject({
        reason: "endpointDisabled",
      });
      expectNothingSent(t);
    });
  });
});
