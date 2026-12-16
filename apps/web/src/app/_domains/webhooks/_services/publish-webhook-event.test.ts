import { describe, expect, it, vi } from "vitest";
import { buildWebhookEventPayload } from "../_helpers/build-webhook-event-payload";
import { reduceWebhookEventPayload } from "../_helpers/reduce-webhook-event-payload";
import { WEBHOOK_SCREENSHOT_URL_LIFE_SECONDS } from "../_helpers/webhook-limits";
import {
  inMemoryWebhookEventStore,
  type StoredWebhookEvent,
} from "./_in-memory-webhook-event-store";
import type {
  PublishableFeedback,
  PublishableWebhookEndpoint,
} from "./_webhook-event-store";
import { publishWebhookEvent } from "./publish-webhook-event";

const NOW = new Date(Date.UTC(2026, 11, 4, 12));
const OCCURRED_AT = new Date(Date.UTC(2026, 11, 4, 11, 59));
const BASE_URL = "https://app.example.com";
const SIGNED_URL = "https://assets.example.test/screenshot?signed";

function buildFeedback(
  overrides: Partial<PublishableFeedback> = {},
): PublishableFeedback {
  return {
    id: "feedback_1",
    status: "new",
    description: "The submit button does nothing",
    videoId: null,
    startMs: null,
    endMs: null,
    frameX: null,
    frameY: null,
    frameWidth: null,
    frameHeight: null,
    pageUrl: "https://client.test/checkout",
    selector: "#submit",
    clickX: 12,
    clickY: 34,
    viewportWidth: 1280,
    viewportHeight: 800,
    browserName: "Chrome",
    browserVersion: "120",
    os: "macOS",
    origin: "widget",
    metadata: { source: "widget" },
    diagnosticTrail: { console: [], network: [] },
    customMetadata: null,
    reviewer: { name: "Dana" },
    createdAt: new Date(Date.UTC(2026, 11, 4, 11, 58)),
    recordingId: null,
    recordingDurationMs: null,
    recordingFormatVersion: null,
    recordingSteps: null,
    recordingStepsVersion: null,
    recordingForm: null,
    transcript: null,
    project: { id: "project_1", name: "Storefront", organizationId: "org_1" },
    video: null,
    screenshot: { key: "screenshots/feedback_1.png" },
    ...overrides,
  };
}

function buildEndpoint(
  overrides: Partial<PublishableWebhookEndpoint & { organizationId: string }>,
) {
  return {
    id: "endpoint_1",
    organizationId: "org_1",
    eventTypes: ["feedback.created", "feedback.status_changed"],
    coversAllProjects: true,
    projectIds: [],
    disabledAt: null,
    payloadVersion: 1,
    ...overrides,
  };
}

const created = {
  type: "feedback.created" as const,
  feedbackId: "feedback_1",
  occurredAt: OCCURRED_AT,
};

const statusChanged = {
  type: "feedback.status_changed" as const,
  feedbackId: "feedback_1",
  occurredAt: OCCURRED_AT,
  status: "resolved" as const,
  previousStatus: "new" as const,
  actor: "agent" as const,
};

function setup({
  feedbacks = [buildFeedback()],
  endpoints = [buildEndpoint({})],
  events = [] as StoredWebhookEvent[],
  hasFeature = true,
  isConfigured = true,
} = {}) {
  const memory = inMemoryWebhookEventStore({ feedbacks, endpoints, events });
  const hasWebhooksFeature = vi.fn(() => Promise.resolve(hasFeature));
  const signScreenshotUrl = vi.fn(() => Promise.resolve(SIGNED_URL));
  let generated = 0;
  const publish = (input: Parameters<typeof publishWebhookEvent>[0]) =>
    publishWebhookEvent(input, {
      store: memory.store,
      now: () => NOW,
      hasWebhooksFeature,
      isConfigured,
      generateId: () => `evt_${(generated += 1)}`,
      signScreenshotUrl,
      baseUrl: BASE_URL,
    });
  return { ...memory, hasWebhooksFeature, signScreenshotUrl, publish };
}

describe("publishWebhookEvent", () => {
  it("creates one pending Delivery for an endpoint registered for the type", async () => {
    const { publish, deliveries } = setup({
      endpoints: [
        buildEndpoint({
          id: "endpoint_created",
          eventTypes: ["feedback.created"],
        }),
        buildEndpoint({
          id: "endpoint_status",
          eventTypes: ["feedback.status_changed"],
        }),
      ],
    });

    const published = await publish(created);

    expect(deliveries).toEqual([
      expect.objectContaining({
        endpointId: "endpoint_created",
        status: "pending",
        nextAttemptAt: null,
        attemptCount: 0,
      }),
    ]);
    expect(published).toEqual([
      { deliveryId: deliveries[0]?.id, endpointId: "endpoint_created" },
    ]);
  });

  describe("Payload versions", () => {
    const buildVersion2 = vi.fn(
      ({
        event,
        screenshotUrl,
      }: {
        event: { id: string };
        screenshotUrl: string | null;
      }) => ({
        version: 2,
        id: event.id,
        screenshotUrl,
      }),
    );

    function publishWithVersion2(
      memory: ReturnType<typeof setup>,
      input: Parameters<typeof publishWebhookEvent>[0],
    ) {
      return publishWebhookEvent(input, {
        store: memory.store,
        now: () => NOW,
        hasWebhooksFeature: memory.hasWebhooksFeature,
        isConfigured: true,
        generateId: () => "evt_shared",
        signScreenshotUrl: memory.signScreenshotUrl,
        baseUrl: BASE_URL,
        snapshotBuilders: {
          1: (snapshotInput) =>
            reduceWebhookEventPayload(buildWebhookEventPayload(snapshotInput)),
          2: buildVersion2,
        },
      });
    }

    it("stores one Webhook event with one id and one snapshot per version when both match", async () => {
      const memory = setup({
        endpoints: [
          buildEndpoint({ id: "endpoint_v1" }),
          buildEndpoint({ id: "endpoint_v2", payloadVersion: 2 }),
          buildEndpoint({ id: "endpoint_v2_bis", payloadVersion: 2 }),
        ],
      });

      await publishWithVersion2(memory, created);

      expect(memory.events).toHaveLength(1);
      expect(memory.events[0]?.publicId).toBe("evt_shared");
      expect(memory.events[0]?.snapshots).toEqual([
        {
          payloadVersion: 1,
          payload: expect.objectContaining({ id: "evt_shared" }),
        },
        {
          payloadVersion: 2,
          payload: { version: 2, id: "evt_shared", screenshotUrl: SIGNED_URL },
        },
      ]);
      expect(memory.deliveries.map((d) => d.endpointId)).toEqual([
        "endpoint_v1",
        "endpoint_v2",
        "endpoint_v2_bis",
      ]);
      expect(memory.signScreenshotUrl).toHaveBeenCalledTimes(1);
    });

    it("stores only the snapshot of the version a matching endpoint needs", async () => {
      const memory = setup({
        endpoints: [
          buildEndpoint({ id: "endpoint_v1" }),
          buildEndpoint({
            id: "endpoint_v2",
            payloadVersion: 2,
            disabledAt: NOW,
          }),
        ],
      });

      await publishWithVersion2(memory, created);

      expect(
        memory.events[0]?.snapshots.map(({ payloadVersion }) => payloadVersion),
      ).toEqual([1]);
    });

    it("never matches an endpoint whose version has no builder", async () => {
      const { publish, events, deliveries } = setup({
        endpoints: [buildEndpoint({ payloadVersion: 3 })],
      });

      expect(await publish(created)).toEqual([]);
      expect(events).toEqual([]);
      expect(deliveries).toEqual([]);
    });
  });

  it("matches an endpoint covering every Project for any Project of the Organization", async () => {
    const { publish, deliveries } = setup({
      feedbacks: [
        buildFeedback({
          project: { id: "project_new", name: "New", organizationId: "org_1" },
        }),
      ],
    });

    await publish(created);

    expect(deliveries.map((d) => d.endpointId)).toEqual(["endpoint_1"]);
  });

  it("matches an endpoint with a chosen list only for its Projects", async () => {
    const { publish, deliveries } = setup({
      endpoints: [
        buildEndpoint({
          id: "endpoint_listed",
          coversAllProjects: false,
          projectIds: ["project_1"],
        }),
        buildEndpoint({
          id: "endpoint_other",
          coversAllProjects: false,
          projectIds: ["project_2"],
        }),
      ],
    });

    await publish(created);

    expect(deliveries.map((d) => d.endpointId)).toEqual(["endpoint_listed"]);
  });

  it("matches nothing with a chosen list left empty", async () => {
    const { publish, events } = setup({
      endpoints: [buildEndpoint({ coversAllProjects: false, projectIds: [] })],
    });

    expect(await publish(created)).toEqual([]);
    expect(events).toEqual([]);
  });

  it("excludes a Disabled endpoint and never considers another Organization's", async () => {
    const { publish, deliveries } = setup({
      endpoints: [
        buildEndpoint({ id: "endpoint_disabled", disabledAt: NOW }),
        buildEndpoint({ id: "endpoint_elsewhere", organizationId: "org_2" }),
        buildEndpoint({ id: "endpoint_enabled" }),
      ],
    });

    await publish(created);

    expect(deliveries.map((d) => d.endpointId)).toEqual(["endpoint_enabled"]);
  });

  it("publishes the creation of a Feedback created through the API to no version 1 endpoint", async () => {
    const { publish, events } = setup({
      feedbacks: [buildFeedback({ origin: "api" })],
    });

    expect(await publish(created)).toEqual([]);
    expect(events).toEqual([]);
  });

  it("still publishes the Status changes of a Feedback created through the API", async () => {
    const { publish, deliveries } = setup({
      feedbacks: [buildFeedback({ origin: "api" })],
    });

    await publish(statusChanged);

    expect(deliveries.map((d) => d.endpointId)).toEqual(["endpoint_1"]);
  });

  it("shares one Webhook event and one snapshot between matching endpoints", async () => {
    const { publish, events, deliveries } = setup({
      endpoints: [
        buildEndpoint({ id: "endpoint_a" }),
        buildEndpoint({ id: "endpoint_b" }),
        buildEndpoint({ id: "endpoint_c", eventTypes: ["feedback.created"] }),
      ],
    });

    const published = await publish(statusChanged);

    expect(events).toHaveLength(1);
    expect(deliveries.map((d) => d.endpointId)).toEqual([
      "endpoint_a",
      "endpoint_b",
    ]);
    expect(deliveries.every((d) => d.webhookEventId === events[0]?.id)).toBe(
      true,
    );
    expect(published).toEqual(
      deliveries.map((d) => ({ deliveryId: d.id, endpointId: d.endpointId })),
    );
    expect(published.map((p) => p.endpointId)).toEqual([
      "endpoint_a",
      "endpoint_b",
    ]);
  });

  it("stores nothing and signs nothing with no matching endpoint", async () => {
    const { publish, events, deliveries, signScreenshotUrl } = setup({
      endpoints: [buildEndpoint({ eventTypes: ["feedback.status_changed"] })],
    });

    expect(await publish(created)).toEqual([]);
    expect(events).toEqual([]);
    expect(deliveries).toEqual([]);
    expect(signScreenshotUrl).not.toHaveBeenCalled();
  });

  it("stores nothing when the Plan does not include webhooks", async () => {
    const { publish, events } = setup({ hasFeature: false });

    expect(await publish(created)).toEqual([]);
    expect(events).toEqual([]);
  });

  it("stores nothing when webhooks are not configured on the instance", async () => {
    const { publish, events, hasWebhooksFeature } = setup({
      isConfigured: false,
    });

    expect(await publish(created)).toEqual([]);
    expect(events).toEqual([]);
    expect(hasWebhooksFeature).not.toHaveBeenCalled();
  });

  it("reads the Plan once per publication", async () => {
    const { publish, hasWebhooksFeature } = setup({
      endpoints: [buildEndpoint({ id: "a" }), buildEndpoint({ id: "b" })],
    });

    await publish(created);

    expect(hasWebhooksFeature).toHaveBeenCalledTimes(1);
    expect(hasWebhooksFeature).toHaveBeenCalledWith("org_1");
  });

  it("stores nothing for a Feedback that no longer exists", async () => {
    const { publish, events } = setup({ feedbacks: [] });

    expect(await publish(created)).toEqual([]);
    expect(events).toEqual([]);
  });

  it("stores nothing for a second feedback.created of the same Feedback", async () => {
    const { publish, events, deliveries } = setup();

    await publish(created);
    expect(await publish(created)).toEqual([]);

    expect(events).toHaveLength(1);
    expect(deliveries).toHaveLength(1);
  });

  it("publishes every Status change of the same Feedback", async () => {
    const { publish, events } = setup();

    await publish(statusChanged);
    await publish({
      ...statusChanged,
      status: "archived",
      previousStatus: "resolved",
    });

    expect(events).toHaveLength(2);
  });

  it("stores the Webhook event with its type, Organization, Project, Feedback, time and evt_ id", async () => {
    const { publish, events } = setup();

    await publish(statusChanged);

    expect(events).toEqual([
      expect.objectContaining({
        publicId: "evt_1",
        type: "feedback.status_changed",
        organizationId: "org_1",
        projectId: "project_1",
        feedbackId: "feedback_1",
        occurredAt: OCCURRED_AT,
        createdAt: NOW,
      }),
    ]);
    expect(events[0]?.publicId).toMatch(/^evt_/);
  });

  it("stores as snapshot the payload of the builder, reduced by the size fallback", async () => {
    const { publish, events, signScreenshotUrl } = setup();

    await publish(statusChanged);

    expect(signScreenshotUrl).toHaveBeenCalledWith(
      { key: "screenshots/feedback_1.png" },
      WEBHOOK_SCREENSHOT_URL_LIFE_SECONDS,
    );
    expect(events[0]?.snapshots).toEqual([
      {
        payloadVersion: 1,
        payload: reduceWebhookEventPayload(
          buildWebhookEventPayload({
            feedback: buildFeedback(),
            event: { ...statusChanged, id: "evt_1" },
            screenshotUrl: SIGNED_URL,
            baseUrl: BASE_URL,
          }),
        ),
      },
    ]);
  });

  it("stores a payload above the ceiling reduced", async () => {
    const { publish, events } = setup({
      feedbacks: [
        buildFeedback({
          diagnosticTrail: { console: ["x".repeat(1_100_000)], network: [] },
        }),
      ],
    });

    await publish(created);

    expect(events[0]?.snapshots[0]?.payload).toMatchObject({
      omitted: ["diagnosticTrail"],
      data: { feedback: { diagnosticTrail: null } },
    });
  });

  it("publishes a null screenshotUrl and signs nothing without a Screenshot", async () => {
    const { publish, events, signScreenshotUrl } = setup({
      feedbacks: [buildFeedback({ screenshot: null })],
    });

    await publish(created);

    expect(signScreenshotUrl).not.toHaveBeenCalled();
    expect(events[0]?.snapshots[0]?.payload).toMatchObject({
      data: { feedback: { screenshotUrl: null } },
    });
  });
});
