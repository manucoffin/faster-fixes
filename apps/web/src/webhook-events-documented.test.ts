import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { CommentRead } from "@/app/_domains/feedback";
import { buildWebhookEventPayload } from "@/app/_domains/webhooks/_helpers/build-webhook-event-payload";
import { buildWebhookEventPayloadVersion2 } from "@/app/_domains/webhooks/_helpers/build-webhook-event-payload-version-2";
import { reduceWebhookEventPayload } from "@/app/_domains/webhooks/_helpers/reduce-webhook-event-payload";
import { reduceWebhookEventPayloadVersion2 } from "@/app/_domains/webhooks/_helpers/reduce-webhook-event-payload-version-2";
import { WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES } from "@/app/_domains/webhooks/_helpers/webhook-limits";
import { serializeComment } from "@/server/api-v2/routes/comment-schema";
import { serializeFeedback } from "@/server/api-v2/routes/feedback-schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A developer models their receiver on the JSON examples of the "Events" docs
// page (Payload version 2) or of the "Payload version 1" page, and nothing
// else ties those examples to the payload builders: a key added, renamed or
// removed in a builder would leave a page describing a shape that is no
// longer sent. This test compares each example with its builder's output for
// the same case, by key paths and not by content.
//
// Two seams, so neither half can pass by construction: the helpers are
// checked against planted content, and each real page is required to yield
// its full examples before any comparison.

const sourceDir = path.dirname(fileURLToPath(import.meta.url));
const eventsPage = path.join(
  sourceDir,
  "content/docs/(documentation)/webhooks/events.mdx",
);
const payloadVersion1Page = path.join(
  sourceDir,
  "content/docs/(documentation)/webhooks/payload-version-1.mdx",
);

const JSON_BLOCK = /^```json\n([\s\S]*?)^```$/gm;

// Their keys come from the customer's site or the browser and vary from one
// Feedback to the next, so only their own key is part of the shape.
const FREE_FORM_KEYS = new Set([
  "metadata",
  "customMetadata",
  "diagnosticTrail",
  "custom_metadata",
]);

/** Every ```json block of a page source, parsed. */
function jsonExamplesIn(source: string): unknown[] {
  return [...source.matchAll(JSON_BLOCK)].map(
    ([, json]) => JSON.parse(json ?? "") as unknown,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The key paths of a value, sorted: `data.feedback.id`, with `[]` for the
 * items of an array, whose paths are merged. A `null` and a scalar add none.
 */
function keyPathsOf(value: unknown, prefix = ""): string[] {
  const paths = new Set<string>();
  if (Array.isArray(value)) {
    for (const item of value) {
      for (const itemPath of keyPathsOf(item, `${prefix}[]`)) {
        paths.add(itemPath);
      }
    }
  } else if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      const keyPath = prefix ? `${prefix}.${key}` : key;
      paths.add(keyPath);
      if (FREE_FORM_KEYS.has(key)) continue;
      for (const childPath of keyPathsOf(child, keyPath)) paths.add(childPath);
    }
  }
  return [...paths].sort();
}

/** The key paths the documented example lacks, and the ones it adds. */
function shapeDifference(documented: unknown, sent: unknown) {
  const documentedPaths = new Set(keyPathsOf(documented));
  const sentPaths = new Set(keyPathsOf(sent));
  return {
    missing: [...sentPaths].filter((keyPath) => !documentedPaths.has(keyPath)),
    extra: [...documentedPaths].filter((keyPath) => !sentPaths.has(keyPath)),
  };
}

describe("jsonExamplesIn", () => {
  it("parses each json block of a page, and only those", () => {
    const page = [
      "# Events",
      "",
      "```json",
      '{ "id": "evt_1", "type": "feedback.created" }',
      "```",
      "",
      "```ts",
      "const ignored = true;",
      "```",
      "",
      "```json",
      '{ "omitted": ["feedback"] }',
      "```",
    ].join("\n");

    expect(jsonExamplesIn(page)).toEqual([
      { id: "evt_1", type: "feedback.created" },
      { omitted: ["feedback"] },
    ]);
  });

  it("finds nothing on a page with no json block", () => {
    expect(jsonExamplesIn("# Events\n\nNo example yet.\n")).toEqual([]);
  });
});

describe("keyPathsOf", () => {
  it("lists nested keys and merges the keys of array items", () => {
    expect(
      keyPathsOf({
        id: "evt_1",
        data: { feedback: { recording: null } },
        sentences: [{ text: "a" }, { text: "b", endedAt: 1 }],
        omitted: [],
      }),
    ).toEqual([
      "data",
      "data.feedback",
      "data.feedback.recording",
      "id",
      "omitted",
      "sentences",
      "sentences[].endedAt",
      "sentences[].text",
    ]);
  });

  it("stops at the free-form objects of the customer and the browser", () => {
    expect(
      keyPathsOf({
        metadata: { elementDescription: "button" },
        customMetadata: { userId: "user_42" },
        diagnosticTrail: { console: [{ level: "error" }] },
      }),
    ).toEqual(["customMetadata", "diagnosticTrail", "metadata"]);
  });
});

describe("shapeDifference", () => {
  const sent = { id: "evt_1", data: { feedback: { id: "f", url: "u" } } };

  it("finds nothing between two payloads of one shape and other content", () => {
    expect(
      shapeDifference(
        { id: "evt_2", data: { feedback: { id: "g", url: "v" } } },
        sent,
      ),
    ).toEqual({ missing: [], extra: [] });
  });

  it("reports a key the example lacks", () => {
    expect(
      shapeDifference({ id: "evt_1", data: { feedback: { id: "f" } } }, sent),
    ).toEqual({ missing: ["data.feedback.url"], extra: [] });
  });

  it("reports a key the example adds", () => {
    expect(
      shapeDifference(
        { id: "evt_1", data: { feedback: { id: "f", url: "u", title: "t" } } },
        sent,
      ),
    ).toEqual({ missing: [], extra: ["data.feedback.title"] });
  });
});

// Builder input of the kind its own tests use, one per documented case.

const OCCURRED_AT = new Date("2026-11-04T09:12:34.000Z");
const BASE_URL = "https://www.faster-fixes.com";
const SCREENSHOT_URL = "https://assets.example.test/shot.png";

const pageFeedback = {
  id: "feedback_1",
  status: "new",
  description: "The Subscribe button does nothing when clicked.",
  videoId: null,
  startMs: null,
  endMs: null,
  frameX: null,
  frameY: null,
  frameWidth: null,
  frameHeight: null,
  pageUrl: "https://acme.com/pricing",
  selector: "#pricing > .plan-pro > button",
  clickX: 64,
  clickY: 18,
  viewportWidth: 1440,
  viewportHeight: 900,
  browserName: "Chrome",
  browserVersion: "142",
  os: "macOS",
  metadata: { elementDescription: 'button "Subscribe"' },
  diagnosticTrail: { console: [], network: [] },
  customMetadata: { userId: "user_42" },
  reviewer: { name: "Sarah" },
  createdAt: new Date("2026-11-04T09:12:33.000Z"),
  // An automatic Recording, as on the documented page Feedback.
  recordingId: "recording_1",
  recordingDurationMs: 42_300,
  recordingFormatVersion: 1,
  recordingSteps: null,
  recordingStepsVersion: null,
  recordingForm: "automatic",
  transcript: null,
  project: { id: "project_1", name: "Acme website", organizationId: "org_1" },
  video: null,
};

const videoFeedback = {
  ...pageFeedback,
  id: "feedback_2",
  videoId: "video_1",
  startMs: 12_340,
  // A marked point: no width or height.
  frameX: 0.42,
  frameY: 0.61,
  pageUrl: null,
  selector: null,
  clickX: null,
  clickY: null,
  viewportWidth: null,
  viewportHeight: null,
  metadata: null,
  diagnosticTrail: null,
  customMetadata: null,
  recordingId: null,
  recordingDurationMs: null,
  recordingFormatVersion: null,
  recordingForm: null,
  video: { id: "video_1", title: "Homepage walkthrough v1" },
};

const narratedFeedback = {
  ...pageFeedback,
  id: "feedback_3",
  description: "",
  selector: null,
  clickX: null,
  clickY: null,
  recordingForm: "narrated",
  transcript: {
    state: "ready",
    language: "en",
    sentences: [
      { text: "The total is wrong.", startedAt: 0, endedAt: 1_200 },
      { text: "It shows the full price.", startedAt: 1_200, endedAt: 2_400 },
    ],
    firstSentence: "The total is wrong.",
  },
};

type BuildInput = Parameters<typeof buildWebhookEventPayload>[0];

function sent(
  feedback: BuildInput["feedback"],
  event: BuildInput["event"],
): unknown {
  // The body as a receiver reads it: JSON text, parsed.
  return JSON.parse(
    JSON.stringify(
      buildWebhookEventPayload({
        feedback,
        event,
        screenshotUrl: SCREENSHOT_URL,
        baseUrl: BASE_URL,
      }),
    ),
  );
}

const createdEvent = {
  id: "evt_1",
  type: "feedback.created" as const,
  occurredAt: OCCURRED_AT,
};

const statusChangedEvent = {
  id: "evt_2",
  type: "feedback.status_changed" as const,
  occurredAt: OCCURRED_AT,
  status: "resolved" as const,
  previousStatus: "in_progress" as const,
  actor: "agent" as const,
};

const LARGE = "x".repeat(WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES);

/**
 * Every name the size fallback writes in `omitted`, collected by reducing
 * oversized payloads that reach each of its removals.
 */
function omittedNamesTheFallbackProduces(): Set<string> {
  const oversized: [BuildInput["feedback"], BuildInput["event"]][] = [
    [
      { ...pageFeedback, diagnosticTrail: LARGE, metadata: LARGE },
      createdEvent,
    ],
    [
      {
        ...narratedFeedback,
        transcript: {
          ...narratedFeedback.transcript,
          sentences: [{ text: LARGE, startedAt: 0, endedAt: 1_200 }],
        },
      },
      createdEvent,
    ],
    [{ ...pageFeedback, description: LARGE }, createdEvent],
  ];
  return new Set(
    oversized.flatMap(
      ([feedback, event]) =>
        reduceWebhookEventPayload(
          buildWebhookEventPayload({
            feedback,
            event,
            screenshotUrl: SCREENSHOT_URL,
            baseUrl: BASE_URL,
          }),
        ).omitted,
    ),
  );
}

function hasField(
  value: unknown,
  key: string,
): value is Record<string, unknown> {
  return isRecord(value) && key in value;
}

function documentedFeedback(example: unknown) {
  if (!hasField(example, "data") || !hasField(example.data, "feedback")) {
    return undefined;
  }
  return example.data.feedback;
}

describe("the Payload version 1 page", () => {
  const examples = jsonExamplesIn(readFileSync(payloadVersion1Page, "utf8"));
  const full = examples.filter(
    (example) =>
      hasField(example, "omitted") &&
      Array.isArray(example.omitted) &&
      example.omitted.length === 0,
  );
  const reduced = examples.filter(
    (example) =>
      hasField(example, "omitted") &&
      Array.isArray(example.omitted) &&
      example.omitted.length > 0,
  );

  const isVideo = (example: unknown) => {
    const feedback = documentedFeedback(example);
    return hasField(feedback, "video") && feedback.video !== null;
  };
  const typeOf = (example: unknown) =>
    hasField(example, "type") ? example.type : undefined;

  const pageCreated = full.find(
    (example) => typeOf(example) === "feedback.created" && !isVideo(example),
  );
  const videoCreated = full.find(
    (example) => typeOf(example) === "feedback.created" && isVideo(example),
  );
  const statusChanged = full.find(
    (example) => typeOf(example) === "feedback.status_changed",
  );

  // Without this, a page that lost an example would compare nothing.
  it("yields its three full examples and the reduced one", () => {
    expect(pageCreated, "no page Feedback created example").toBeDefined();
    expect(videoCreated, "no Video Feedback created example").toBeDefined();
    expect(statusChanged, "no Status changed example").toBeDefined();
    expect(reduced, "no example carrying `omitted`").not.toHaveLength(0);
  });

  it.each([
    ["a page Feedback created", () => pageCreated, pageFeedback, createdEvent],
    [
      "a Video Feedback created",
      () => videoCreated,
      videoFeedback,
      createdEvent,
    ],
    [
      "a Status changed",
      () => statusChanged,
      narratedFeedback,
      statusChangedEvent,
    ],
  ] as const)(
    "documents %s with the keys the builder sends",
    (_, documented, feedback, event) => {
      expect(shapeDifference(documented(), sent(feedback, event))).toEqual({
        missing: [],
        extra: [],
      });
    },
  );

  it("documents an envelope carrying `omitted` with names the size fallback produces", () => {
    const envelopeKeys = keyPathsOf(sent(pageFeedback, createdEvent)).filter(
      (keyPath) => !keyPath.includes("."),
    );
    const producible = omittedNamesTheFallbackProduces();

    for (const example of reduced) {
      const topLevelKeys = keyPathsOf(example).filter(
        (keyPath) => !keyPath.includes("."),
      );
      expect(topLevelKeys).toEqual(envelopeKeys);
      const omitted = hasField(example, "omitted") ? example.omitted : [];
      expect(Array.isArray(omitted) ? omitted : []).not.toHaveLength(0);
      for (const name of Array.isArray(omitted) ? omitted : []) {
        expect([...producible]).toContain(name);
      }
    }
  });
});

// Payload version 2: the Feedback and the Comment go through the API's own
// serializers, so a key the API gains or loses reaches this comparison too.

type ApiFeedbackRead = Parameters<typeof serializeFeedback>[0];
type Version2Input = Parameters<typeof buildWebhookEventPayloadVersion2>[0];

const ORGANIZATION_ID = "c3a7e9f1-2b4d-4f6a-8c0e-1d3f5a7b9c2e";
const PROJECT = {
  id: "9e2f4a61-5b3c-4d8e-a7f1-2c6b8d0e3f45",
  name: "Acme website",
};
const REVIEWER = { id: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e", name: "Sarah" };
const MEMBER = { id: "7a9c1e3f-5b7d-4f9a-8c2e-0b4d6f8a1c3e", name: "Alex" };
const TOKEN = {
  id: "2c4e6a8b-0d1f-4b3c-9e5a-7f9b1d3e5a7c",
  name: "Release bot",
};
const LABEL_BUG = "4b6d8f0a-2c4e-4a6c-8e0a-2c4e6a8b0d1f";
const LABEL_CHECKOUT = "5c7e9a1b-3d5f-4b7d-9f1b-3d5f7a9c1e2a";

const at = (iso: string) => new Date(iso);
const epoch = (iso: string) => at(iso).getTime();

/** A page Feedback with an automatic Recording, a trail and an Attachment. */
const pageFeedbackRead: ApiFeedbackRead = {
  item: {
    id: "0b6c1f52-3d8e-4a9b-8c7d-1e2f3a4b5c6d",
    status: "new",
    description: "The Subscribe button does nothing when clicked.",
    videoId: null,
    pageUrl: "https://acme.com/pricing",
    selection: null,
    selector: "#pricing > .plan-pro > button",
    clickX: 64,
    clickY: 18,
    viewportWidth: 1440,
    viewportHeight: 900,
    browserName: "Chrome",
    browserVersion: "142",
    os: "macOS",
    screenshotUrl: "https://…/shot.png?X-Amz-Expires=604800&…",
    metadata: { elementDescription: 'button "Subscribe"' },
    diagnosticTrail: {
      console: [
        {
          level: "error",
          message:
            "TypeError: Cannot read properties of undefined (reading 'id')",
          timestamp: epoch("2026-12-16T09:12:31.000Z"),
          count: 1,
        },
      ],
      network: [
        {
          method: "POST",
          url: "https://acme.com/api/subscribe",
          status: 500,
          duration: 182,
          timestamp: epoch("2026-12-16T09:12:30.800Z"),
        },
      ],
    },
    customMetadata: { userId: "user_42", release: "2.4.1" },
    reviewerName: REVIEWER.name,
    createdAt: at("2026-12-16T09:12:33.000Z"),
    recording: {
      durationMs: 42_300,
      startedAt: epoch("2026-12-16T09:11:50.700Z"),
      endedAt: epoch("2026-12-16T09:12:33.000Z"),
      readable: true,
      steps: [
        {
          type: "click",
          timestamp: epoch("2026-12-16T09:12:29.000Z"),
          offsetMs: -4_000,
          label: "Subscribe",
          selector: "#pricing > .plan-pro > button",
          detail: null,
        },
      ],
      url: "https://…/recording.json?X-Amz-Expires=300&…",
      form: "automatic",
      transcript: null,
    },
  },
  project: PROJECT,
  reviewer: REVIEWER,
  assignee: null,
  labels: [],
  priority: null,
  dueDate: null,
  updatedAt: at("2026-12-16T09:12:33.000Z"),
  awaitingReplySince: null,
  feedbackLinkParts: null,
  attachments: [
    {
      id: "8b1d3f5a-7c9e-4b2d-8f4a-6c8e0a2b4d6f",
      filename: "steps.pdf",
      contentType: "application/pdf",
      size: 182_044,
      state: "ready",
      feedbackId: "0b6c1f52-3d8e-4a9b-8c7d-1e2f3a4b5c6d",
      commentId: null,
      url: "https://…/steps.pdf?X-Amz-Expires=300&…",
      urlExpiresAt: at("2026-12-16T09:17:34.000Z"),
      createdAt: at("2026-12-16T09:12:20.000Z"),
      updatedAt: at("2026-12-16T09:12:22.000Z"),
    },
  ],
};

/** A Feedback on a Video: no page context, no Recording, no Attachment. */
const videoFeedbackRead: ApiFeedbackRead = {
  ...pageFeedbackRead,
  item: {
    ...pageFeedbackRead.item,
    id: "7a8b9c0d-1e2f-4a3b-9c4d-5e6f7a8b9c0d",
    description: "The logo jumps when the menu opens.",
    videoId: "d4f0a2c1-7e3b-4b7a-9a1e-2c5f8e9d1b23",
    pageUrl: null,
    selection: {
      startMs: 12_340,
      endMs: null,
      point: { x: 0.42, y: 0.61 },
      area: null,
    },
    selector: null,
    clickX: null,
    clickY: null,
    viewportWidth: null,
    viewportHeight: null,
    screenshotUrl: "https://…/frame.jpg?X-Amz-Expires=604800&…",
    metadata: null,
    diagnosticTrail: null,
    customMetadata: null,
    reviewerName: "Curious Otter",
    createdAt: at("2026-12-16T09:20:05.000Z"),
    recording: null,
  },
  reviewer: {
    id: "6f8a0c2e-4b6d-4f8a-a0c2-e4b6d8f0a2c4",
    name: "Curious Otter",
  },
  updatedAt: at("2026-12-16T09:20:05.000Z"),
  attachments: [],
};

/** A narrated Recording with its transcript, triaged by the team. */
const narratedFeedbackRead: ApiFeedbackRead = {
  ...pageFeedbackRead,
  item: {
    ...pageFeedbackRead.item,
    id: "5c1e9a7b-2f4d-4c8e-9b3a-6d7e8f9a0b1c",
    status: "in_progress",
    description: "",
    pageUrl: "https://acme.com/checkout",
    selector: null,
    clickX: null,
    clickY: null,
    browserName: "Safari",
    browserVersion: "18.1",
    screenshotUrl: null,
    metadata: {},
    diagnosticTrail: null,
    customMetadata: { userId: "user_42" },
    createdAt: at("2026-12-15T10:02:11.000Z"),
    recording: {
      durationMs: 108_000,
      startedAt: epoch("2026-12-15T10:00:23.000Z"),
      endedAt: epoch("2026-12-15T10:02:11.000Z"),
      readable: true,
      steps: [
        {
          type: "click",
          timestamp: epoch("2026-12-15T10:01:40.000Z"),
          offsetMs: -31_000,
          label: "Apply coupon",
          selector: "#coupon > button",
          detail: null,
        },
      ],
      url: "https://…/recording.json?X-Amz-Expires=300&…",
      form: "narrated",
      transcript: {
        state: "ready",
        language: "en",
        sentences: [
          {
            text: "The total is wrong after I add a coupon.",
            startedAt: epoch("2026-12-15T10:01:42.400Z"),
            endedAt: epoch("2026-12-15T10:01:45.100Z"),
          },
        ],
      },
    },
  },
  assignee: MEMBER,
  labels: [{ id: LABEL_BUG, name: "Bug" }],
  priority: "high",
  dueDate: "2026-12-18",
  updatedAt: at("2026-12-16T14:40:00.000Z"),
  attachments: [],
};

/** The page Feedback after the Reviewer answered, Awaiting reply. */
const awaitingReplyFeedbackRead: ApiFeedbackRead = {
  ...pageFeedbackRead,
  item: { ...pageFeedbackRead.item, status: "in_progress" },
  assignee: MEMBER,
  labels: [{ id: LABEL_BUG, name: "Bug" }],
  priority: "high",
  dueDate: null,
  updatedAt: at("2026-12-16T11:30:00.000Z"),
  awaitingReplySince: at("2026-12-16T11:30:00.000Z"),
};

const reviewerReplyRead: CommentRead = {
  id: "6d8f0b2c-4e6a-4c8e-9a1c-3e5f7a9b1d2f",
  feedbackId: "0b6c1f52-3d8e-4a9b-8c7d-1e2f3a4b5c6d",
  visibility: "reviewer",
  body: "It still fails after a refresh. The console shows the same error.",
  author: { kind: "reviewer", id: REVIEWER.id, name: REVIEWER.name },
  attachments: [
    {
      id: "9c2e4a6b-8d0f-4c3e-a5b7-9d1f3a5c7e9b",
      filename: "console.png",
      contentType: "image/png",
      size: 48_211,
      state: "ready",
      feedbackId: "0b6c1f52-3d8e-4a9b-8c7d-1e2f3a4b5c6d",
      commentId: "6d8f0b2c-4e6a-4c8e-9a1c-3e5f7a9b1d2f",
      url: "https://…/console.png?X-Amz-Expires=300&…",
      urlExpiresAt: at("2026-12-16T11:35:01.000Z"),
      createdAt: at("2026-12-16T11:29:40.000Z"),
      updatedAt: at("2026-12-16T11:29:41.000Z"),
    },
  ],
  editedAt: null,
  notifiedAt: null,
  createdAt: at("2026-12-16T11:30:00.000Z"),
  updatedAt: at("2026-12-16T11:30:00.000Z"),
};

function asApi(read: ApiFeedbackRead) {
  // As a token holding `comments:reply` reads it, the strictest case: the
  // Feedback link it gets is one a payload never carries.
  return serializeFeedback(read, { withFeedbackLink: true, baseUrl: BASE_URL });
}

/** The version 2 builder's input for each documented case. */
const version2Cases = {
  pageCreated: {
    feedback: asApi(pageFeedbackRead),
    organizationId: ORGANIZATION_ID,
    actor: { type: "reviewer", reviewer: REVIEWER },
    event: {
      id: "evt_3f9a1c7e5b2d48f6a0c9e1b7d4f2a8c6",
      type: "feedback.created",
      occurredAt: at("2026-12-16T09:12:34.000Z"),
    },
  },
  videoCreated: {
    feedback: asApi(videoFeedbackRead),
    organizationId: ORGANIZATION_ID,
    actor: { type: "reviewer", reviewer: videoFeedbackRead.reviewer },
    event: {
      id: "evt_8d2b6f0a4c1e49a7b3f5d9c2e6a0b4f1",
      type: "feedback.created",
      occurredAt: at("2026-12-16T09:20:05.000Z"),
    },
  },
  statusChanged: {
    feedback: asApi(narratedFeedbackRead),
    organizationId: ORGANIZATION_ID,
    actor: { type: "api", token: TOKEN },
    event: {
      id: "evt_c7e1a9f3b5d24086a2c4e6f8b0d1a3c5",
      type: "feedback.status_changed",
      occurredAt: at("2026-12-16T14:40:00.000Z"),
      status: "resolved",
      previousStatus: "in_progress",
    },
  },
  updated: {
    feedback: asApi({
      ...narratedFeedbackRead,
      labels: [
        { id: LABEL_BUG, name: "Bug" },
        { id: LABEL_CHECKOUT, name: "Checkout" },
      ],
      priority: "urgent",
    }),
    organizationId: ORGANIZATION_ID,
    actor: { type: "user", user: MEMBER, client: null },
    event: {
      id: "evt_a4c6e8f0b2d14a6c8e0f2b4d6a8c0e2f",
      type: "feedback.updated",
      occurredAt: at("2026-12-16T11:05:00.000Z"),
      changes: {
        priority: { from: "high", to: "urgent" },
        labels: { added: [LABEL_CHECKOUT], removed: [] },
      },
      labelIds: [LABEL_BUG, LABEL_CHECKOUT],
    },
  },
  commentCreated: {
    feedback: asApi(awaitingReplyFeedbackRead),
    organizationId: ORGANIZATION_ID,
    actor: { type: "reviewer", reviewer: REVIEWER },
    event: {
      id: "evt_e2a4c6b8d0f143a5c7e9b1d3f5a7c9e1",
      type: "comment.created",
      occurredAt: at("2026-12-16T11:30:00.000Z"),
      comment: serializeComment(reviewerReplyRead),
    },
  },
} satisfies Record<string, Version2Input>;

/** The body as a receiver reads it: JSON text, parsed. */
function sentVersion2(input: Version2Input): unknown {
  return JSON.parse(JSON.stringify(buildWebhookEventPayloadVersion2(input)));
}

/**
 * Every name the version 2 size fallback writes in `omitted`, collected by
 * reducing oversized payloads that reach each of its removals.
 */
function omittedNamesTheVersion2FallbackProduces(): Set<string> {
  const oversized: ApiFeedbackRead[] = [
    {
      ...pageFeedbackRead,
      item: {
        ...pageFeedbackRead.item,
        metadata: { large: LARGE },
        diagnosticTrail: {
          console: [{ level: "log", message: LARGE, timestamp: 0 }],
          network: [],
        },
      },
    },
    {
      ...narratedFeedbackRead,
      item: {
        ...narratedFeedbackRead.item,
        recording: narratedFeedbackRead.item.recording && {
          ...narratedFeedbackRead.item.recording,
          transcript: {
            state: "ready",
            language: "en",
            sentences: [{ text: LARGE, startedAt: 0, endedAt: 1_200 }],
          },
        },
      },
    },
    {
      ...pageFeedbackRead,
      item: { ...pageFeedbackRead.item, description: LARGE },
    },
  ];
  const names = oversized.flatMap(
    (read) =>
      reduceWebhookEventPayloadVersion2(
        buildWebhookEventPayloadVersion2({
          ...version2Cases.pageCreated,
          feedback: asApi(read),
        }),
      ).omitted,
  );
  const largeComment = reduceWebhookEventPayloadVersion2(
    buildWebhookEventPayloadVersion2({
      ...version2Cases.commentCreated,
      event: {
        ...version2Cases.commentCreated.event,
        comment: serializeComment({ ...reviewerReplyRead, body: LARGE }),
      },
    }),
  ).omitted;
  return new Set([...names, ...largeComment]);
}

describe("the Events page", () => {
  // The API signs the Feedback link the payload then drops.
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-test-secret-test-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const examples = jsonExamplesIn(readFileSync(eventsPage, "utf8"));
  const envelopes = examples.filter((example) => hasField(example, "omitted"));
  const full = envelopes.filter(
    (example) => Array.isArray(example.omitted) && example.omitted.length === 0,
  );
  const reduced = envelopes.filter(
    (example) => Array.isArray(example.omitted) && example.omitted.length > 0,
  );

  const typeOf = (example: unknown) =>
    hasField(example, "type") ? example.type : undefined;
  const isVideo = (example: unknown) => {
    const feedback = documentedFeedback(example);
    return hasField(feedback, "video_id") && feedback.video_id !== null;
  };
  const findFull = (type: string, video = false) =>
    full.find(
      (example) => typeOf(example) === type && isVideo(example) === video,
    );

  const documented = {
    pageCreated: findFull("feedback.created"),
    videoCreated: findFull("feedback.created", true),
    statusChanged: findFull("feedback.status_changed"),
    updated: findFull("feedback.updated"),
    commentCreated: findFull("comment.created"),
  };

  // Without this, a page that lost an example would compare nothing.
  it("yields a full example of each type, a Video one and a reduced one", () => {
    for (const [name, example] of Object.entries(documented)) {
      expect(example, `no ${name} example`).toBeDefined();
    }
    expect(reduced, "no example carrying `omitted`").not.toHaveLength(0);
  });

  it.each(Object.keys(version2Cases) as (keyof typeof version2Cases)[])(
    "documents %s with the keys the builder sends",
    (name) => {
      expect(
        shapeDifference(documented[name], sentVersion2(version2Cases[name])),
      ).toEqual({ missing: [], extra: [] });
    },
  );

  it("documents an envelope carrying `omitted` with names the size fallback produces", () => {
    const envelopeKeys = keyPathsOf(
      sentVersion2(version2Cases.pageCreated),
    ).filter((keyPath) => !keyPath.includes("."));
    const producible = omittedNamesTheVersion2FallbackProduces();

    for (const example of reduced) {
      const topLevelKeys = keyPathsOf(example).filter(
        (keyPath) => !keyPath.includes("."),
      );
      expect(topLevelKeys).toEqual(envelopeKeys);
      const omitted = hasField(example, "omitted") ? example.omitted : [];
      for (const name of Array.isArray(omitted) ? omitted : []) {
        expect([...producible]).toContain(name);
      }
    }
  });
});
