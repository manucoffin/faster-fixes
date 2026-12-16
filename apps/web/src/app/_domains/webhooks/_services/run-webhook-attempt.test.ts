import { Webhook } from "standardwebhooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateSigningSecret } from "../_helpers/generate-signing-secret";
import { WEBHOOK_ATTEMPT_MAX_COUNT } from "../_helpers/webhook-limits";
import type { WebhookAttemptMode } from "../_types/webhook-attempt-mode";
import { inMemoryWebhookDeliveryStore } from "./_in-memory-webhook-delivery-store";
import { runWebhookAttempt } from "./run-webhook-attempt";
import type {
  SendWebhookAttemptOutput,
  sendWebhookAttempt,
} from "./send-webhook-attempt";
import type { WebhookEndpointEmail } from "./request-webhook-endpoint-email";
import { WebhookAttemptSigningError } from "./webhook-attempt-signing-error";

const NOW = new Date(Date.UTC(2026, 11, 4, 12));
const HOUR = 60 * 60 * 1000;
const SECRET = generateSigningSecret();
const NEW_SECRET = generateSigningSecret();
const PAYLOAD = {
  id: "evt_abc",
  type: "feedback.created",
  data: { feedback: { id: "feedback_1", comment: "Le bouton est cassé" } },
};
const policy = { isCloud: true, allowedRanges: [] };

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

type Fixture = NonNullable<Parameters<typeof inMemoryWebhookDeliveryStore>[0]>;
type Item<T> = NonNullable<T> extends readonly (infer I)[] ? I : never;

function setup({
  delivery = {},
  event = {},
  endpoint = {},
  attempts = [],
}: {
  delivery?: Partial<Item<Fixture["deliveries"]>>;
  event?: Partial<Item<Fixture["events"]>>;
  endpoint?: Partial<Item<Fixture["endpoints"]>>;
  attempts?: Fixture["attempts"];
} = {}) {
  const fixture = inMemoryWebhookDeliveryStore({
    endpoints: [
      {
        id: "endpoint_1",
        url: "https://example.com/hooks",
        disabledAt: null,
        ...endpoint,
      },
    ],
    signingSecrets: [
      {
        id: "secret_1",
        endpointId: "endpoint_1",
        secretEncrypted: `encrypted:${SECRET}`,
        createdAt: new Date(NOW.getTime() - 48 * HOUR),
        expiresAt: null,
      },
    ],
    events: [
      {
        id: "event_1",
        publicId: "evt_abc",
        snapshots: { 1: PAYLOAD },
        feedbackId: "feedback_1",
        projectId: "project_1",
        ...event,
      },
    ],
    deliveries: [
      {
        id: "delivery_1",
        webhookEventId: "event_1",
        endpointId: "endpoint_1",
        status: "pending",
        isTest: false,
        nextAttemptAt: null,
        stopReason: null,
        completedAt: null,
        ...delivery,
      },
    ],
    attempts,
  });

  const outcomes: SendWebhookAttemptOutput[] = [];
  const send = vi.fn<typeof sendWebhookAttempt>(() =>
    Promise.resolve(outcomes.shift() ?? success),
  );
  const requestEmail = vi.fn<
    (email: WebhookEndpointEmail, endpointId: string) => Promise<void>
  >(() => Promise.resolve());
  let clock = NOW;
  const deps = {
    requestEmail,
    store: fixture.store,
    send,
    now: () => clock,
    readSigningSecret: (encrypted: string) =>
      encrypted.replace(/^encrypted:/, ""),
    policy,
  };

  return {
    ...fixture,
    send,
    requestEmail,
    deps,
    willAnswer: (...next: SendWebhookAttemptOutput[]) => outcomes.push(...next),
    advance: (ms: number) => {
      clock = new Date(clock.getTime() + ms);
      vi.setSystemTime(clock);
    },
    run: (mode: WebhookAttemptMode = "automatic") =>
      runWebhookAttempt({ deliveryId: "delivery_1", mode }, deps),
    delivery: () => fixture.deliveries[0],
  };
}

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

describe("runWebhookAttempt, automatic mode", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("marks the Delivery succeeded on a success, records the Attempt and asks for no retry", async () => {
    const t = setup();

    await expect(t.run()).resolves.toEqual({
      isSent: true,
      statusCode: 204,
      failureReason: null,
      durationMs: 120,
      deliveryStatus: "succeeded",
      retryAt: null,
    });
    expect(t.delivery()).toMatchObject({
      status: "succeeded",
      completedAt: NOW,
      nextAttemptAt: null,
    });
    expect(t.attempts).toEqual([
      expect.objectContaining({
        deliveryId: "delivery_1",
        attemptedAt: NOW,
        durationMs: 120,
        responseStatus: 204,
        failureReason: null,
        responseBody: "ok",
        isManual: false,
      }),
    ]);
  });

  it("records the reason of a failure, sets retrying and asks for the retry at the scheduled time", async () => {
    const t = setup();
    t.willAnswer(timeout);

    const retryAt = new Date(NOW.getTime() + 5000);
    await expect(t.run()).resolves.toEqual({
      isSent: true,
      statusCode: null,
      failureReason: "timeout",
      durationMs: 10_000,
      deliveryStatus: "retrying",
      retryAt,
    });
    expect(t.delivery()).toMatchObject({
      status: "retrying",
      nextAttemptAt: retryAt,
      completedAt: null,
    });
    expect(t.attempts[0]).toMatchObject({
      responseStatus: null,
      failureReason: "Timed out: no complete response within 10 seconds.",
      responseBody: null,
    });
  });

  it("keeps the code and the excerpt of a non-2xx response", async () => {
    const t = setup();
    t.willAnswer(serverError);

    await t.run();

    expect(t.attempts[0]).toMatchObject({
      responseStatus: 500,
      failureReason: null,
      responseBody: "boom",
    });
  });

  it("schedules each retry from the rank counted in the store", async () => {
    const t = setup({
      delivery: { status: "retrying" },
      attempts: [automaticAttempt(1), automaticAttempt(2)],
    });
    t.willAnswer(serverError);

    const result = await t.run();

    // The third Attempt failed: the next one waits 30 minutes.
    expect(result.retryAt).toEqual(new Date(NOW.getTime() + 30 * 60 * 1000));
  });

  it("marks the Delivery failed at the eighth failure and asks for no retry", async () => {
    const t = setup({
      delivery: { status: "retrying" },
      attempts: Array.from({ length: WEBHOOK_ATTEMPT_MAX_COUNT - 1 }, (_, i) =>
        automaticAttempt(i + 1),
      ),
    });
    t.willAnswer(serverError);

    await expect(t.run()).resolves.toMatchObject({
      isSent: true,
      deliveryStatus: "failed",
      retryAt: null,
    });
    expect(t.delivery()).toMatchObject({
      status: "failed",
      stopReason: null,
      nextAttemptAt: null,
      completedAt: NOW,
    });
  });

  it("leaves manual Attempts out of the rank", async () => {
    const t = setup({
      delivery: { status: "retrying" },
      attempts: [
        automaticAttempt(1),
        { ...automaticAttempt(2), isManual: true },
        { ...automaticAttempt(3), isManual: true },
      ],
    });
    t.willAnswer(serverError);

    const result = await t.run();

    // Rank 2: the next one waits 5 minutes.
    expect(result.retryAt).toEqual(new Date(NOW.getTime() + 5 * 60 * 1000));
  });

  it("uses the endpoint's current URL and current valid secrets, changed between two Attempts", async () => {
    const t = setup();
    t.willAnswer(serverError, success);

    await t.run();
    expect(t.send.mock.calls[0]?.[0].url).toBe("https://example.com/hooks");
    const firstHeaders = t.send.mock.calls[0]?.[0].headers ?? {};
    expect(firstHeaders["webhook-signature"]?.split(" ")).toHaveLength(1);

    t.endpoints[0]!.url = "https://example.com/fixed";
    t.signingSecrets[0]!.expiresAt = new Date(NOW.getTime() + 24 * HOUR);
    t.signingSecrets.push({
      id: "secret_2",
      endpointId: "endpoint_1",
      secretEncrypted: `encrypted:${NEW_SECRET}`,
      createdAt: NOW,
      expiresAt: null,
    });
    t.advance(5000);

    await t.run();
    const second = t.send.mock.calls[1]?.[0];
    expect(second?.url).toBe("https://example.com/fixed");
    expect(second?.headers["webhook-signature"]?.split(" ")).toHaveLength(2);
    for (const secret of [SECRET, NEW_SECRET]) {
      expect(() =>
        new Webhook(secret).verify(second?.body ?? "", second?.headers ?? {}),
      ).not.toThrow();
    }
  });

  it("stops signing with a secret once it expired", async () => {
    const t = setup({ delivery: { status: "retrying" } });
    t.signingSecrets[0]!.expiresAt = new Date(NOW.getTime() - 1);
    t.signingSecrets.push({
      id: "secret_2",
      endpointId: "endpoint_1",
      secretEncrypted: `encrypted:${NEW_SECRET}`,
      createdAt: new Date(NOW.getTime() - HOUR),
      expiresAt: null,
    });

    await t.run();
    const sent = t.send.mock.calls[0]?.[0];

    expect(() =>
      new Webhook(NEW_SECRET).verify(sent?.body ?? "", sent?.headers ?? {}),
    ).not.toThrow();
    expect(() =>
      new Webhook(SECRET).verify(sent?.body ?? "", sent?.headers ?? {}),
    ).toThrow();
  });

  it("sends the same body text on every Attempt and records the headers as sent", async () => {
    const t = setup();
    t.willAnswer(serverError, success);

    await t.run();
    t.advance(5000);
    await t.run();

    const [first, second] = t.send.mock.calls.map(([input]) => input);
    expect(first?.body).toBe(JSON.stringify(PAYLOAD));
    expect(second?.body).toBe(first?.body);
    expect(first?.policy).toBe(policy);
    expect(t.attempts.map(({ requestHeaders }) => requestHeaders)).toEqual([
      first?.headers,
      second?.headers,
    ]);
    expect(first?.headers).toMatchObject({
      "webhook-id": "evt_abc",
      "webhook-timestamp": String(NOW.getTime() / 1000),
      "content-type": "application/json",
      "user-agent": expect.stringContaining("FasterFixes"),
    });
    expect(() =>
      new Webhook(SECRET).verify(first?.body ?? "", first?.headers ?? {}),
    ).not.toThrow();
  });

  it("sends the snapshot of the endpoint's Payload version", async () => {
    const t = setup({
      endpoint: { payloadVersion: 2 },
      event: { snapshots: { 1: PAYLOAD, 2: { version: 2 } } },
    });

    await t.run();

    expect(t.send.mock.calls[0]?.[0].body).toBe(JSON.stringify({ version: 2 }));
  });

  it("fails a Delivery whose endpoint's Payload version has no snapshot", async () => {
    const t = setup({
      endpoint: { payloadVersion: 2 },
      event: { snapshots: { 1: PAYLOAD } },
    });

    await expect(t.run()).resolves.toMatchObject({
      reason: "payloadDeleted",
      deliveryStatus: "failed",
    });
    expect(t.send).not.toHaveBeenCalled();
  });

  it("stops a Delivery to a Disabled endpoint with its reason and no request", async () => {
    const t = setup({
      delivery: { status: "retrying", nextAttemptAt: NOW },
      endpoint: { disabledAt: new Date(NOW.getTime() - HOUR) },
    });

    await expect(t.run()).resolves.toEqual({
      isSent: false,
      reason: "endpointDisabled",
      deliveryStatus: "failed",
      retryAt: null,
    });
    expect(t.send).not.toHaveBeenCalled();
    expect(t.attempts).toEqual([]);
    expect(t.delivery()).toMatchObject({
      status: "failed",
      stopReason: "endpoint_disabled",
      nextAttemptAt: null,
      completedAt: NOW,
    });
  });

  it("does nothing for a missing Delivery", async () => {
    const t = setup();

    await expect(
      runWebhookAttempt({ deliveryId: "gone", mode: "automatic" }, t.deps),
    ).resolves.toEqual({
      isSent: false,
      reason: "deliveryNotFound",
      deliveryStatus: null,
      retryAt: null,
    });
    expect(t.send).not.toHaveBeenCalled();
  });

  it.each(["succeeded", "failed"] as const)(
    "sends nothing for a Delivery already %s",
    async (status) => {
      const t = setup({ delivery: { status, completedAt: NOW } });

      await expect(t.run()).resolves.toMatchObject({
        isSent: false,
        reason: "deliveryOver",
        deliveryStatus: status,
      });
      expect(t.send).not.toHaveBeenCalled();
      expect(t.attempts).toEqual([]);
    },
  );

  it("refuses a test Delivery", async () => {
    const t = setup({
      delivery: { isTest: true },
      event: { publicId: "evt_test_abc", feedbackId: null, projectId: null },
    });

    await expect(t.run()).resolves.toMatchObject({
      isSent: false,
      reason: "testDelivery",
      deliveryStatus: "pending",
    });
    expect(t.send).not.toHaveBeenCalled();
  });

  it("sends nothing, records nothing and raises with no valid Signing secret", async () => {
    const t = setup();
    t.signingSecrets[0]!.expiresAt = new Date(NOW.getTime() - 1);

    await expect(t.run()).rejects.toBeInstanceOf(WebhookAttemptSigningError);
    expect(t.send).not.toHaveBeenCalled();
    expect(t.attempts).toEqual([]);
    expect(t.delivery()).toMatchObject({ status: "pending" });
  });

  it("sends nothing, records nothing and raises when the encryption key is missing", async () => {
    const t = setup();
    const unreadable = () => {
      throw new TypeError("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY is not set");
    };

    await expect(
      runWebhookAttempt(
        { deliveryId: "delivery_1", mode: "automatic" },
        { ...t.deps, readSigningSecret: unreadable },
      ),
    ).rejects.toBeInstanceOf(WebhookAttemptSigningError);
    expect(t.send).not.toHaveBeenCalled();
    expect(t.attempts).toEqual([]);
  });

  it.each([
    ["Feedback", { feedbackId: null }],
    ["Project", { projectId: null }],
  ])(
    "never sends a real event whose %s is gone: clears the snapshot and fails the Delivery",
    async (_, gone) => {
      const t = setup({ delivery: { status: "retrying" }, event: gone });

      await expect(t.run()).resolves.toEqual({
        isSent: false,
        reason: "payloadDeleted",
        deliveryStatus: "failed",
        retryAt: null,
      });
      expect(t.send).not.toHaveBeenCalled();
      expect(t.events[0]?.snapshots).toEqual({});
      expect(t.delivery()).toMatchObject({
        status: "failed",
        stopReason: "payload_deleted",
        nextAttemptAt: null,
        completedAt: NOW,
      });
    },
  );

  it("fails a Delivery whose snapshot was already removed", async () => {
    const t = setup({ event: { snapshots: {} } });

    await expect(t.run()).resolves.toMatchObject({
      reason: "payloadDeleted",
      deliveryStatus: "failed",
    });
    expect(t.send).not.toHaveBeenCalled();
  });

  it("clears the snapshot of a finished Delivery's deleted Feedback and keeps its outcome", async () => {
    const t = setup({
      delivery: { status: "succeeded", completedAt: NOW },
      event: { feedbackId: null },
    });

    await expect(t.run()).resolves.toMatchObject({
      reason: "payloadDeleted",
      deliveryStatus: "succeeded",
    });
    expect(t.events[0]?.snapshots).toEqual({});
    expect(t.delivery()).toMatchObject({
      status: "succeeded",
      stopReason: null,
    });
  });
});

describe("runWebhookAttempt, endpoint health", () => {
  const DAY = 24 * HOUR;
  const lastRank = () =>
    Array.from({ length: WEBHOOK_ATTEMPT_MAX_COUNT - 1 }, (_, i) =>
      automaticAttempt(i + 1),
    );

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts the streak at the first failure and keeps it at the next ones", async () => {
    const t = setup();
    t.willAnswer(serverError, serverError);

    await t.run();
    expect(t.endpoints[0]).toMatchObject({
      failingSince: NOW,
      failureEmailSent: false,
    });

    t.advance(5000);
    await t.run();
    expect(t.endpoints[0]?.failingSince).toEqual(NOW);
    expect(t.requestEmail).not.toHaveBeenCalled();
  });

  it("clears the streak and resets the flag on a success", async () => {
    const t = setup({
      endpoint: {
        failingSince: new Date(NOW.getTime() - DAY),
        failureEmailSent: true,
      },
    });

    await t.run();

    expect(t.endpoints[0]).toMatchObject({
      failingSince: null,
      failureEmailSent: false,
    });
    expect(t.requestEmail).not.toHaveBeenCalled();
  });

  it("requests the first failed Delivery email at a Delivery's eighth failure and sets the flag", async () => {
    const t = setup({
      delivery: { status: "retrying" },
      attempts: lastRank(),
      endpoint: { failingSince: new Date(NOW.getTime() - DAY) },
    });
    t.willAnswer(serverError);

    await t.run();

    expect(t.requestEmail.mock.calls).toEqual([
      ["firstFailedDelivery", "endpoint_1"],
    ]);
    expect(t.endpoints[0]).toMatchObject({
      failureEmailSent: true,
      failingSince: new Date(NOW.getTime() - DAY),
      disabledAt: null,
    });
  });

  it("requests no email at a failure before the eighth", async () => {
    const t = setup({
      delivery: { status: "retrying" },
      attempts: lastRank().slice(1),
    });
    t.willAnswer(serverError);

    await t.run();

    expect(t.requestEmail).not.toHaveBeenCalled();
    expect(t.endpoints[0]?.failureEmailSent).toBe(false);
  });

  it("requests the first failed Delivery email once per streak", async () => {
    const t = setup({
      delivery: { status: "retrying" },
      attempts: lastRank(),
      endpoint: {
        failingSince: new Date(NOW.getTime() - DAY),
        failureEmailSent: true,
      },
    });
    t.willAnswer(serverError);

    await t.run();

    expect(t.requestEmail).not.toHaveBeenCalled();
    expect(t.delivery()?.status).toBe("failed");
  });

  it("requests it again once a success ended the streak", async () => {
    const t = setup({
      endpoint: {
        failingSince: new Date(NOW.getTime() - DAY),
        failureEmailSent: true,
      },
    });
    // A success on this Delivery ends the streak.
    await t.run();

    t.deliveries.push({
      id: "delivery_2",
      webhookEventId: "event_1",
      endpointId: "endpoint_1",
      status: "retrying",
      isTest: false,
      nextAttemptAt: null,
      stopReason: null,
      completedAt: null,
    });
    t.attempts.push(
      ...lastRank().map((attempt) => ({
        ...attempt,
        deliveryId: "delivery_2",
      })),
    );
    t.willAnswer(serverError);
    t.advance(HOUR);

    await runWebhookAttempt(
      { deliveryId: "delivery_2", mode: "automatic" },
      t.deps,
    );

    expect(t.requestEmail.mock.calls).toEqual([
      ["firstFailedDelivery", "endpoint_1"],
    ]);
  });

  it("leaves the endpoint enabled just before 5 days of failures", async () => {
    const t = setup({
      delivery: { status: "retrying" },
      endpoint: { failingSince: new Date(NOW.getTime() - 5 * DAY + 1) },
    });
    t.willAnswer(serverError);

    await t.run();

    expect(t.endpoints[0]?.disabledAt).toBeNull();
    expect(t.delivery()?.status).toBe("retrying");
  });

  it("disables the endpoint at the failure that crosses 5 days and fails every Delivery under way to it", async () => {
    const t = setup({
      delivery: { status: "retrying" },
      attempts: [automaticAttempt(1)],
      endpoint: { failingSince: new Date(NOW.getTime() - 5 * DAY) },
    });
    const other = (
      id: string,
      status: "pending" | "retrying" | "succeeded",
    ) => ({
      id,
      webhookEventId: "event_1",
      endpointId: "endpoint_1",
      status,
      isTest: false,
      nextAttemptAt: null,
      stopReason: null,
      completedAt: null,
    });
    t.deliveries.push(
      other("pending_1", "pending"),
      other("retrying_1", "retrying"),
      other("done_1", "succeeded"),
      { ...other("elsewhere_1", "pending"), endpointId: "endpoint_2" },
    );
    t.willAnswer(serverError);

    await expect(t.run()).resolves.toMatchObject({
      isSent: true,
      deliveryStatus: "failed",
      retryAt: null,
    });

    expect(t.endpoints[0]).toMatchObject({
      disabledAt: NOW,
      disabledCause: "faster_fixes",
      disabledById: null,
    });
    const byId = (id: string) => t.deliveries.find((d) => d.id === id);
    for (const id of ["delivery_1", "pending_1", "retrying_1"]) {
      expect(byId(id)).toMatchObject({
        status: "failed",
        stopReason: "endpoint_disabled",
        nextAttemptAt: null,
        completedAt: NOW,
      });
    }
    expect(byId("done_1")?.status).toBe("succeeded");
    expect(byId("elsewhere_1")?.status).toBe("pending");
    expect(t.requestEmail.mock.calls).toEqual([
      ["endpointDisabled", "endpoint_1"],
    ]);
  });

  it("requests only the endpoint Disabled email when the eighth failure also crosses 5 days", async () => {
    const t = setup({
      delivery: { status: "retrying" },
      attempts: lastRank(),
      endpoint: { failingSince: new Date(NOW.getTime() - 6 * DAY) },
    });
    t.willAnswer(serverError);

    await t.run();

    expect(t.requestEmail.mock.calls).toEqual([
      ["endpointDisabled", "endpoint_1"],
    ]);
    expect(t.endpoints[0]?.failureEmailSent).toBe(false);
    // Its Attempts ran out on their own.
    expect(t.delivery()).toMatchObject({ status: "failed", stopReason: null });
  });

  it("can disable at the first failure of a streak older than 5 days", async () => {
    const t = setup({
      endpoint: { failingSince: new Date(NOW.getTime() - 10 * DAY) },
    });
    t.willAnswer(timeout);

    await t.run();

    expect(t.endpoints[0]?.disabledAt).toEqual(NOW);
    expect(t.requestEmail.mock.calls).toEqual([
      ["endpointDisabled", "endpoint_1"],
    ]);
  });

  it.each([
    [
      "a Disabled endpoint",
      { endpoint: { disabledAt: new Date(NOW.getTime() - HOUR) }, event: {} },
    ],
    ["a missing payload", { endpoint: {}, event: { snapshots: {} } }],
    ["a deleted Feedback", { endpoint: {}, event: { feedbackId: null } }],
  ])(
    "leaves the health fields alone and requests nothing for a Delivery stopped by %s",
    async (_, overrides) => {
      const failingSince = new Date(NOW.getTime() - 6 * DAY);
      const t = setup({
        delivery: { status: "retrying" },
        attempts: lastRank(),
        ...overrides,
        endpoint: { failingSince, ...overrides.endpoint },
      });

      await t.run();

      expect(t.send).not.toHaveBeenCalled();
      expect(t.endpoints[0]).toMatchObject({
        failingSince,
        failureEmailSent: false,
      });
      expect(t.requestEmail).not.toHaveBeenCalled();
    },
  );
});

describe("runWebhookAttempt, manual mode", () => {
  const DAY = 24 * HOUR;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends one Attempt flagged manual, with the same webhook-id and body", async () => {
    const t = setup({
      delivery: { status: "failed", completedAt: NOW },
      attempts: [automaticAttempt(1)],
    });

    await t.run("manual");

    expect(t.send).toHaveBeenCalledOnce();
    const sent = t.send.mock.calls[0]?.[0];
    expect(sent?.headers["webhook-id"]).toBe("evt_abc");
    expect(sent?.body).toBe(JSON.stringify(PAYLOAD));
    expect(t.attempts.at(-1)).toMatchObject({
      isManual: true,
      responseStatus: 204,
    });
  });

  it("leaves the status and the next Attempt time on a failure and asks for no retry", async () => {
    const nextAttemptAt = new Date(NOW.getTime() + 2 * HOUR);
    const t = setup({
      delivery: { status: "retrying", nextAttemptAt },
      attempts: [automaticAttempt(1), automaticAttempt(2)],
    });
    t.willAnswer(serverError);

    await expect(t.run("manual")).resolves.toEqual({
      isSent: true,
      statusCode: 500,
      failureReason: null,
      durationMs: 80,
      deliveryStatus: "retrying",
      retryAt: null,
    });
    expect(t.delivery()).toMatchObject({
      status: "retrying",
      nextAttemptAt,
      completedAt: null,
    });
  });

  it("marks the Delivery succeeded on a success, and the following automatic call sends nothing", async () => {
    const t = setup({
      delivery: {
        status: "retrying",
        nextAttemptAt: new Date(NOW.getTime() + HOUR),
      },
      attempts: [automaticAttempt(1)],
      endpoint: { failingSince: new Date(NOW.getTime() - DAY) },
    });

    await expect(t.run("manual")).resolves.toMatchObject({
      isSent: true,
      deliveryStatus: "succeeded",
      retryAt: null,
    });
    expect(t.delivery()).toMatchObject({
      status: "succeeded",
      nextAttemptAt: null,
      completedAt: NOW,
    });
    expect(t.endpoints[0]?.failingSince).toBeNull();

    await expect(t.run()).resolves.toMatchObject({
      isSent: false,
      reason: "deliveryOver",
    });
    expect(t.send).toHaveBeenCalledOnce();
  });

  it("marks a Delivery stopped by a Disabled endpoint succeeded and drops its stop reason", async () => {
    const t = setup({
      delivery: {
        status: "failed",
        stopReason: "endpoint_disabled",
        completedAt: new Date(NOW.getTime() - DAY),
      },
    });

    await t.run("manual");

    expect(t.delivery()).toMatchObject({
      status: "succeeded",
      stopReason: null,
      completedAt: NOW,
    });
  });

  it("starts the streak on a failure and requests no first failed Delivery email", async () => {
    const t = setup({
      delivery: { status: "failed", completedAt: NOW },
      attempts: Array.from({ length: WEBHOOK_ATTEMPT_MAX_COUNT }, (_, i) =>
        automaticAttempt(i + 1),
      ),
    });
    t.willAnswer(timeout);

    await t.run("manual");

    expect(t.endpoints[0]).toMatchObject({
      failingSince: NOW,
      failureEmailSent: false,
      disabledAt: null,
    });
    expect(t.requestEmail).not.toHaveBeenCalled();
  });

  it("disables the endpoint on a failure that crosses 5 days and fails the Deliveries under way", async () => {
    const t = setup({
      delivery: { status: "retrying" },
      attempts: [automaticAttempt(1)],
      endpoint: { failingSince: new Date(NOW.getTime() - 5 * DAY) },
    });
    t.willAnswer(serverError);

    await expect(t.run("manual")).resolves.toMatchObject({
      isSent: true,
      deliveryStatus: "failed",
    });

    expect(t.endpoints[0]).toMatchObject({
      disabledAt: NOW,
      disabledCause: "faster_fixes",
    });
    expect(t.delivery()).toMatchObject({
      status: "failed",
      stopReason: "endpoint_disabled",
    });
    expect(t.requestEmail.mock.calls).toEqual([
      ["endpointDisabled", "endpoint_1"],
    ]);
  });

  it("is not counted in the rank of the automatic Attempts", async () => {
    const t = setup({
      delivery: { status: "retrying" },
      attempts: [automaticAttempt(1)],
    });
    t.willAnswer(serverError, serverError);

    await t.run("manual");
    // The automatic Attempt that follows is the second, retried 5 minutes
    // on; counting the manual one would make it the third, at 30 minutes.
    await expect(t.run()).resolves.toMatchObject({
      retryAt: new Date(NOW.getTime() + 5 * 60 * 1000),
    });
  });

  it.each([
    [
      "a pending Delivery",
      { delivery: { status: "pending" as const } },
      "deliveryPending",
    ],
    [
      "a test Delivery",
      {
        delivery: { status: "failed" as const, isTest: true },
        event: { publicId: "evt_test_abc", feedbackId: null, projectId: null },
      },
      "testDelivery",
    ],
    [
      "a Delivery with no snapshot",
      { delivery: { status: "failed" as const }, event: { snapshots: {} } },
      "payloadDeleted",
    ],
    [
      "a Delivery whose Feedback is gone",
      {
        delivery: { status: "failed" as const },
        event: { feedbackId: null },
      },
      "payloadDeleted",
    ],
    [
      "a Disabled endpoint",
      {
        delivery: { status: "retrying" as const },
        endpoint: { disabledAt: new Date(NOW.getTime() - HOUR) },
      },
      "endpointDisabled",
    ],
  ])("is refused on %s", async (_, overrides, reason) => {
    const t = setup({ attempts: [automaticAttempt(1)], ...overrides });
    const before = { ...t.delivery() };

    await expect(t.run("manual")).resolves.toMatchObject({
      isSent: false,
      reason,
    });
    expect(t.send).not.toHaveBeenCalled();
    expect(t.attempts).toHaveLength(1);
    if (reason !== "payloadDeleted") expect(t.delivery()).toEqual(before);
  });
});

describe("runWebhookAttempt, test mode", () => {
  const DAY = 24 * HOUR;
  const testDelivery = {
    delivery: { isTest: true },
    event: { publicId: "evt_test_abc", feedbackId: null, projectId: null },
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends one Attempt on a Disabled endpoint and returns its response code and duration", async () => {
    const t = setup({
      ...testDelivery,
      endpoint: { disabledAt: new Date(NOW.getTime() - DAY) },
    });

    await expect(t.run("test")).resolves.toEqual({
      isSent: true,
      statusCode: 204,
      failureReason: null,
      durationMs: 120,
      deliveryStatus: "succeeded",
      retryAt: null,
    });
    expect(t.send).toHaveBeenCalledOnce();
    expect(t.delivery()).toMatchObject({
      status: "succeeded",
      completedAt: NOW,
    });
  });

  it("ends the Delivery failed on a failure, never retried", async () => {
    const t = setup(testDelivery);
    t.willAnswer(serverError);

    await expect(t.run("test")).resolves.toMatchObject({
      isSent: true,
      statusCode: 500,
      deliveryStatus: "failed",
      retryAt: null,
    });
    expect(t.delivery()).toMatchObject({
      status: "failed",
      nextAttemptAt: null,
      completedAt: NOW,
    });
  });

  it.each([
    ["a success", success],
    ["a failure", serverError],
  ])("leaves the health fields and emails alone on %s", async (_, answer) => {
    const failingSince = new Date(NOW.getTime() - 6 * DAY);
    const t = setup({
      ...testDelivery,
      endpoint: { failingSince, failureEmailSent: true },
    });
    t.willAnswer(answer);

    await t.run("test");

    expect(t.endpoints[0]).toMatchObject({
      failingSince,
      failureEmailSent: true,
      disabledAt: null,
    });
    expect(t.requestEmail).not.toHaveBeenCalled();
  });

  it("is refused on a real Delivery", async () => {
    const t = setup();

    await expect(t.run("test")).resolves.toMatchObject({
      isSent: false,
      reason: "realDelivery",
    });
    expect(t.send).not.toHaveBeenCalled();
    expect(t.delivery()?.status).toBe("pending");
  });

  it("is refused on a test Delivery already over", async () => {
    const t = setup({
      ...testDelivery,
      delivery: { isTest: true, status: "succeeded", completedAt: NOW },
    });

    await expect(t.run("test")).resolves.toMatchObject({
      isSent: false,
      reason: "deliveryOver",
    });
    expect(t.send).not.toHaveBeenCalled();
  });
});
