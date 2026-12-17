import { describe, expect, it, vi } from "vitest";
import type {
  ApiV2Actor,
  ApiV2Comment,
} from "@/server/api-v2/routes/comment-schema";
import type { ApiV2Feedback } from "@/server/api-v2/routes/feedback-schema";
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

/** The same Feedback as API v2 returns it. */
function buildApiFeedback(): ApiV2Feedback {
  return {
    id: "feedback_1",
    status: "new",
    description: "The submit button does nothing",
    project: { id: "project_1", name: "Storefront" },
    reviewer: { id: "reviewer_1", name: "Dana" },
    video_id: null,
    page_url: "https://client.test/checkout",
    selection: null,
    selector: "#submit",
    click_x: 12,
    click_y: 34,
    viewport_width: 1280,
    viewport_height: 800,
    browser_name: "Chrome",
    browser_version: "120",
    os: "macOS",
    screenshot_url: "https://assets.example.test/screenshot?short-lived",
    metadata: { source: "widget" },
    diagnostic_trail: { console: [], network: [], left_out: null },
    custom_metadata: null,
    recording: null,
    attachments: [],
    assignee: null,
    labels: [],
    priority: null,
    due_date: null,
    awaiting_reply: false,
    awaiting_reply_since: null,
    feedback_link: null,
    dashboard_url: `${BASE_URL}/inbox?feedbackId=feedback_1`,
    created_at: "2026-12-04T11:58:00.000Z",
    updated_at: "2026-12-04T11:58:00.000Z",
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
  apiFeedbacks = [buildApiFeedback()],
  apiComments = [] as { comment: ApiV2Comment; actor: ApiV2Actor }[],
  creationActors = {} as Record<string, ApiV2Actor>,
  hasFeature = true,
  isConfigured = true,
} = {}) {
  const memory = inMemoryWebhookEventStore({
    feedbacks,
    endpoints,
    events,
    apiFeedbacks,
    apiComments,
    creationActors,
  });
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
          1: ({ event, ...snapshotInput }) =>
            event.type === "comment.created" ||
            event.type === "feedback.updated"
              ? null
              : reduceWebhookEventPayload(
                  buildWebhookEventPayload({ ...snapshotInput, event }),
                ),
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

  describe("Payload version 2", () => {
    const RELEASE_BOT: ApiV2Actor = {
      type: "api",
      token: { id: "token_1", name: "Release bot" },
    };

    function snapshotOf(
      events: StoredWebhookEvent[],
      payloadVersion: number,
    ): Record<string, unknown> | undefined {
      return events[0]?.snapshots.find(
        (snapshot) => snapshot.payloadVersion === payloadVersion,
      )?.payload as Record<string, unknown> | undefined;
    }

    it("sends feedback.created in the version 2 envelope, naming the Reviewer", async () => {
      const { publish, events } = setup({
        endpoints: [buildEndpoint({ payloadVersion: 2 })],
        creationActors: {
          feedback_1: {
            type: "reviewer",
            reviewer: { id: "reviewer_1", name: "Dana" },
          },
        },
      });

      await publish(created);

      expect(snapshotOf(events, 2)).toEqual({
        id: "evt_1",
        type: "feedback.created",
        created_at: OCCURRED_AT.toISOString(),
        organization: { id: "org_1" },
        project: { id: "project_1", name: "Storefront" },
        actor: {
          type: "reviewer",
          reviewer: { id: "reviewer_1", name: "Dana" },
        },
        data: {
          feedback: { ...buildApiFeedback(), screenshot_url: SIGNED_URL },
        },
        omitted: [],
      });
    });

    it("names the Reviewer of the Feedback when its creation has no Activity entry", async () => {
      const { publish, events } = setup({
        endpoints: [buildEndpoint({ payloadVersion: 2 })],
      });

      await publish(created);

      expect(snapshotOf(events, 2)?.actor).toEqual({
        type: "reviewer",
        reviewer: { id: "reviewer_1", name: "Dana" },
      });
    });

    it("sends a Feedback created through the API to version 2 endpoints only, naming the token", async () => {
      const { publish, events, deliveries } = setup({
        feedbacks: [buildFeedback({ origin: "api" })],
        endpoints: [
          buildEndpoint({ id: "endpoint_v1" }),
          buildEndpoint({ id: "endpoint_v2", payloadVersion: 2 }),
        ],
        creationActors: { feedback_1: RELEASE_BOT },
      });

      await publish(created);

      expect(deliveries.map(({ endpointId }) => endpointId)).toEqual([
        "endpoint_v2",
      ]);
      expect(
        events[0]?.snapshots.map(({ payloadVersion }) => payloadVersion),
      ).toEqual([2]);
      expect(snapshotOf(events, 2)?.actor).toEqual(RELEASE_BOT);
    });

    it("stores one event with one id and a snapshot in each format when both versions match", async () => {
      const { publish, events, signScreenshotUrl } = setup({
        endpoints: [
          buildEndpoint({ id: "endpoint_v1" }),
          buildEndpoint({ id: "endpoint_v2", payloadVersion: 2 }),
        ],
      });

      await publish(created);

      expect(events).toHaveLength(1);
      expect(snapshotOf(events, 1)).toMatchObject({
        id: "evt_1",
        createdAt: OCCURRED_AT.toISOString(),
      });
      expect(snapshotOf(events, 2)).toMatchObject({
        id: "evt_1",
        created_at: OCCURRED_AT.toISOString(),
      });
      expect(signScreenshotUrl).toHaveBeenCalledTimes(1);
    });

    it.each([
      [
        "a Member",
        { kind: "user", userId: "user_1", name: "Alex Martin" },
        {
          type: "user",
          user: { id: "user_1", name: "Alex Martin" },
          client: null,
        },
      ],
      [
        "an API token",
        { kind: "api", apiTokenId: "token_1", name: "Release bot" },
        RELEASE_BOT,
      ],
      [
        "a Tracker",
        { kind: "tracker", tracker: "linear", name: "Linear" },
        { type: "tracker", tracker: "linear" },
      ],
    ] as const)(
      "sends feedback.status_changed in the version 2 envelope, naming %s",
      async (_kind, changedBy, actor) => {
        const { publish, events } = setup({
          endpoints: [buildEndpoint({ payloadVersion: 2 })],
        });

        await publish({ ...statusChanged, changedBy });

        expect(snapshotOf(events, 2)).toEqual({
          id: "evt_1",
          type: "feedback.status_changed",
          created_at: OCCURRED_AT.toISOString(),
          organization: { id: "org_1" },
          project: { id: "project_1", name: "Storefront" },
          actor,
          data: {
            feedback: {
              ...buildApiFeedback(),
              status: "resolved",
              screenshot_url: SIGNED_URL,
            },
            previous_status: "new",
          },
          omitted: [],
        });
      },
    );

    it("reports archived for the Archived Status, whatever the Feedback holds now", async () => {
      const { publish, events } = setup({
        endpoints: [buildEndpoint({ payloadVersion: 2 })],
      });

      // The stored Feedback is still `new`: it changed again before publication.
      await publish({
        ...statusChanged,
        status: "archived",
        previousStatus: "in_progress",
        changedBy: { kind: "user", userId: "user_1", name: "Alex Martin" },
      });

      expect(snapshotOf(events, 2)?.data).toMatchObject({
        feedback: { status: "archived" },
        previous_status: "in_progress",
      });
    });

    it("sends one status change to both versions under one id, version 1 unchanged", async () => {
      const { publish, events } = setup({
        endpoints: [
          buildEndpoint({ id: "endpoint_v1" }),
          buildEndpoint({ id: "endpoint_v2", payloadVersion: 2 }),
        ],
      });

      await publish({
        ...statusChanged,
        status: "archived",
        changedBy: { kind: "api", apiTokenId: "token_1", name: "Release bot" },
      });

      expect(events).toHaveLength(1);
      expect(snapshotOf(events, 1)).toEqual(
        reduceWebhookEventPayload(
          buildWebhookEventPayload({
            feedback: buildFeedback(),
            event: {
              ...statusChanged,
              status: "archived",
              id: "evt_1",
            },
            screenshotUrl: SIGNED_URL,
            baseUrl: BASE_URL,
          }),
        ),
      );
      expect(snapshotOf(events, 2)).toMatchObject({
        id: "evt_1",
        actor: RELEASE_BOT,
      });
    });

    it("names the MCP client of a Member in version 2 and leaves version 1 a plain user", async () => {
      const { publish, events } = setup({
        endpoints: [
          buildEndpoint({ id: "endpoint_v1" }),
          buildEndpoint({ id: "endpoint_v2", payloadVersion: 2 }),
        ],
      });

      await publish({
        ...statusChanged,
        actor: "user",
        changedBy: {
          kind: "user",
          userId: "user_1",
          clientName: "Claude Code",
          name: "Alex Martin",
        },
      });

      expect(snapshotOf(events, 1)).toMatchObject({
        data: { actor: "user" },
      });
      expect(JSON.stringify(snapshotOf(events, 1))).not.toContain(
        "Claude Code",
      );
      expect(snapshotOf(events, 2)?.actor).toEqual({
        type: "user",
        user: { id: "user_1", name: "Alex Martin" },
        client: { name: "Claude Code" },
      });
    });

    it("names the Tracker of a status change sent before the event carried the full Actor", async () => {
      const { publish, events } = setup({
        endpoints: [buildEndpoint({ payloadVersion: 2 })],
      });

      await publish({ ...statusChanged, actor: "tracker", origin: "jira" });

      expect(snapshotOf(events, 2)?.actor).toEqual({
        type: "tracker",
        tracker: "jira",
      });
    });

    it("sends a version 1 endpoint no type outside its two, even one stored on it", async () => {
      const { publish, events } = setup({
        endpoints: [buildEndpoint({ eventTypes: ["feedback.updated"] })],
      });

      // A type cast: the publication input only knows the catalogue.
      expect(
        await publish({
          ...created,
          type: "feedback.updated",
        } as unknown as typeof created),
      ).toEqual([]);
      expect(events).toEqual([]);
    });

    it("stores nothing when the Feedback is gone before its version 2 read", async () => {
      const { publish, events, deliveries } = setup({
        endpoints: [
          buildEndpoint({ id: "endpoint_v1" }),
          buildEndpoint({ id: "endpoint_v2", payloadVersion: 2 }),
        ],
        apiFeedbacks: [],
      });

      expect(await publish(created)).toEqual([]);
      expect(events).toEqual([]);
      expect(deliveries).toEqual([]);
    });
  });

  describe("comment.created", () => {
    const REVIEWER: ApiV2Actor = {
      type: "reviewer",
      reviewer: { id: "reviewer_1", name: "Dana" },
    };

    function buildApiComment(
      overrides: Partial<ApiV2Comment> = {},
    ): ApiV2Comment {
      return {
        id: "comment_1",
        feedback_id: "feedback_1",
        visibility: "reviewer",
        body: "Still broken on my phone.",
        author: REVIEWER,
        attachments: [],
        edited_at: null,
        notified_at: null,
        created_at: OCCURRED_AT.toISOString(),
        updated_at: OCCURRED_AT.toISOString(),
        ...overrides,
      };
    }

    const commentCreated = {
      type: "comment.created" as const,
      feedbackId: "feedback_1",
      occurredAt: OCCURRED_AT,
      commentId: "comment_1",
    };

    it("sends the Comment and the whole Feedback, naming its author", async () => {
      const { publish, events, deliveries } = setup({
        endpoints: [
          buildEndpoint({ payloadVersion: 2, eventTypes: ["comment.created"] }),
        ],
        apiComments: [{ comment: buildApiComment(), actor: REVIEWER }],
      });

      await publish(commentCreated);

      expect(deliveries).toHaveLength(1);
      expect(events[0]).toMatchObject({
        type: "comment.created",
        feedbackId: "feedback_1",
      });
      expect(events[0]?.snapshots).toEqual([
        {
          payloadVersion: 2,
          payload: {
            id: "evt_1",
            type: "comment.created",
            created_at: OCCURRED_AT.toISOString(),
            organization: { id: "org_1" },
            project: { id: "project_1", name: "Storefront" },
            actor: REVIEWER,
            data: {
              comment: buildApiComment(),
              feedback: { ...buildApiFeedback(), screenshot_url: SIGNED_URL },
            },
            omitted: [],
          },
        },
      ]);
    });

    it("names the author under the name of the posting", async () => {
      const actor: ApiV2Actor = {
        type: "user",
        user: { id: "user_1", name: "Alex M." },
        client: { name: "Claude Code" },
      };
      const { publish, events } = setup({
        endpoints: [
          buildEndpoint({ payloadVersion: 2, eventTypes: ["comment.created"] }),
        ],
        apiComments: [
          {
            comment: buildApiComment({
              visibility: "internal",
              author: {
                type: "user",
                user: { id: "user_1", name: "Alex" },
                client: { name: "Claude Code" },
              },
            }),
            actor,
          },
        ],
      });

      await publish(commentCreated);

      expect(events[0]?.snapshots[0]?.payload).toMatchObject({
        actor,
        data: { comment: { visibility: "internal" } },
      });
    });

    it("never reaches a version 1 endpoint, even one storing the type", async () => {
      const { publish, events } = setup({
        endpoints: [
          buildEndpoint({
            id: "endpoint_v1",
            eventTypes: ["feedback.created", "comment.created"],
          }),
        ],
        apiComments: [{ comment: buildApiComment(), actor: REVIEWER }],
      });

      expect(await publish(commentCreated)).toEqual([]);
      expect(events).toEqual([]);
    });

    it("stores only the version 2 snapshot beside a version 1 endpoint", async () => {
      const { publish, events, deliveries } = setup({
        endpoints: [
          buildEndpoint({ id: "endpoint_v1" }),
          buildEndpoint({
            id: "endpoint_v2",
            payloadVersion: 2,
            eventTypes: ["comment.created"],
          }),
        ],
        apiComments: [{ comment: buildApiComment(), actor: REVIEWER }],
      });

      await publish(commentCreated);

      expect(deliveries.map(({ endpointId }) => endpointId)).toEqual([
        "endpoint_v2",
      ]);
      expect(
        events[0]?.snapshots.map(({ payloadVersion }) => payloadVersion),
      ).toEqual([2]);
    });

    it("stores nothing for a Comment deleted before publication", async () => {
      const { publish, events, deliveries } = setup({
        endpoints: [
          buildEndpoint({ payloadVersion: 2, eventTypes: ["comment.created"] }),
        ],
        apiComments: [],
      });

      expect(await publish(commentCreated)).toEqual([]);
      expect(events).toEqual([]);
      expect(deliveries).toEqual([]);
    });

    it("publishes every Comment of the same Feedback", async () => {
      const { publish, events } = setup({
        endpoints: [
          buildEndpoint({ payloadVersion: 2, eventTypes: ["comment.created"] }),
        ],
        apiComments: [
          { comment: buildApiComment(), actor: REVIEWER },
          { comment: buildApiComment({ id: "comment_2" }), actor: REVIEWER },
        ],
      });

      await publish(commentCreated);
      await publish({ ...commentCreated, commentId: "comment_2" });

      expect(events).toHaveLength(2);
    });

    it("sends nothing to an endpoint registered for other types", async () => {
      const { publish, events } = setup({
        endpoints: [buildEndpoint({ payloadVersion: 2 })],
        apiComments: [{ comment: buildApiComment(), actor: REVIEWER }],
      });

      expect(await publish(commentCreated)).toEqual([]);
      expect(events).toEqual([]);
    });
  });

  describe("feedback.updated", () => {
    const feedbackUpdated = {
      type: "feedback.updated" as const,
      feedbackId: "feedback_1",
      occurredAt: OCCURRED_AT,
      changedBy: {
        kind: "api" as const,
        apiTokenId: "token_1",
        name: "Release bot",
      },
      changes: {
        priority: { from: null, to: "urgent" as const },
        dueDate: { from: null, to: "2026-12-31" },
        labels: {
          added: ["label_2"],
          removed: [],
          labelIds: ["label_1", "label_2"],
        },
        awaitingReply: { from: true as const, to: false as const },
      },
    };

    it("sends the Feedback with the values the write set and what changed, naming the token", async () => {
      const { publish, events, deliveries } = setup({
        endpoints: [
          buildEndpoint({
            payloadVersion: 2,
            eventTypes: ["feedback.updated"],
          }),
        ],
      });

      await publish(feedbackUpdated);

      expect(deliveries).toHaveLength(1);
      expect(events[0]?.snapshots).toEqual([
        {
          payloadVersion: 2,
          payload: {
            id: "evt_1",
            type: "feedback.updated",
            created_at: OCCURRED_AT.toISOString(),
            organization: { id: "org_1" },
            project: { id: "project_1", name: "Storefront" },
            actor: {
              type: "api",
              token: { id: "token_1", name: "Release bot" },
            },
            data: {
              feedback: {
                ...buildApiFeedback(),
                screenshot_url: SIGNED_URL,
                priority: "urgent",
                due_date: "2026-12-31",
                labels: ["label_1", "label_2"],
                awaiting_reply: false,
                awaiting_reply_since: null,
              },
              changes: {
                priority: { from: null, to: "urgent" },
                due_date: { from: null, to: "2026-12-31" },
                labels: { added: ["label_2"], removed: [] },
                awaiting_reply: { from: true, to: false },
              },
            },
            omitted: [],
          },
        },
      ]);
    });

    it("names a Member under the name of the change", async () => {
      const { publish, events } = setup({
        endpoints: [
          buildEndpoint({
            payloadVersion: 2,
            eventTypes: ["feedback.updated"],
          }),
        ],
      });

      await publish({
        ...feedbackUpdated,
        changedBy: { kind: "user", userId: "user_1", name: "Alex M." },
        changes: { assignee: { from: null, to: "member_2" } },
      });

      expect(events[0]?.snapshots[0]?.payload).toMatchObject({
        actor: {
          type: "user",
          user: { id: "user_1", name: "Alex M." },
          client: null,
        },
        data: {
          feedback: { assignee: "member_2" },
          changes: { assignee: { from: null, to: "member_2" } },
        },
      });
    });

    it("names the Reviewer who edited the Description, the new text in the Feedback", async () => {
      const { publish, events } = setup({
        endpoints: [
          buildEndpoint({
            payloadVersion: 2,
            eventTypes: ["feedback.updated"],
          }),
        ],
      });

      await publish({
        ...feedbackUpdated,
        changedBy: {
          kind: "reviewer",
          reviewerId: "reviewer_1",
          name: "Dana",
        },
        changes: { description: true },
      });

      expect(events[0]?.snapshots[0]?.payload).toMatchObject({
        actor: {
          type: "reviewer",
          reviewer: { id: "reviewer_1", name: "Dana" },
        },
        data: {
          feedback: { description: buildApiFeedback().description },
          changes: { description: true },
        },
      });
    });

    it("never reaches a version 1 endpoint, even one storing the type", async () => {
      const { publish, events } = setup({
        endpoints: [
          buildEndpoint({
            id: "endpoint_v1",
            eventTypes: ["feedback.created", "feedback.updated"],
          }),
        ],
      });

      expect(await publish(feedbackUpdated)).toEqual([]);
      expect(events).toEqual([]);
    });

    it("sends nothing to an endpoint registered for other types", async () => {
      const { publish, events } = setup({
        endpoints: [buildEndpoint({ payloadVersion: 2 })],
      });

      expect(await publish(feedbackUpdated)).toEqual([]);
      expect(events).toEqual([]);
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
