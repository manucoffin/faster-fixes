import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { buildWebhookEventPayload } from "@/app/_domains/webhooks/_helpers/build-webhook-event-payload";
import { reduceWebhookEventPayload } from "@/app/_domains/webhooks/_helpers/reduce-webhook-event-payload";
import { WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES } from "@/app/_domains/webhooks/_helpers/webhook-limits";
import { describe, expect, it } from "vitest";

// A developer models their receiver on the JSON examples of the "Events" docs
// page, and nothing else ties those examples to the payload builder: a key
// added, renamed or removed in the builder would leave the page describing a
// shape that is no longer sent. This test compares each example with the
// builder's output for the same case, by key paths and not by content.
//
// Two seams, so neither half can pass by construction: the helpers are
// checked against planted content, and the real page is required to yield its
// three full examples before any comparison.

const sourceDir = path.dirname(fileURLToPath(import.meta.url));
const eventsPage = path.join(sourceDir, "content/docs/webhooks/events.mdx");

const JSON_BLOCK = /^```json\n([\s\S]*?)^```$/gm;

// Their keys come from the customer's site or the browser and vary from one
// Feedback to the next, so only their own key is part of the shape.
const FREE_FORM_KEYS = new Set([
  "metadata",
  "customMetadata",
  "diagnosticTrail",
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

describe("the Events page", () => {
  const examples = jsonExamplesIn(readFileSync(eventsPage, "utf8"));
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
