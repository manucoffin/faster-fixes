import { describe, expect, it } from "vitest";
import { buildWebhookEventPayload } from "./build-webhook-event-payload";
import { narratedFeedback } from "./_webhook-event-payload-fixtures";
import { reduceWebhookEventPayload } from "./reduce-webhook-event-payload";
import { WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES } from "./webhook-limits";

const CEILING = WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES;
// Over half the ceiling, so any two such fields together exceed it.
const LARGE = Math.ceil(CEILING * 0.6);

type Sizes = {
  comment?: string;
  diagnosticTrail?: string | null;
  metadata?: string | null;
  sentence?: string | null;
};

/** A payload whose fields hold texts of the given sizes. */
function payloadWith({
  comment = "The menu flickers",
  diagnosticTrail = "trail",
  metadata = "widget",
  sentence = "The menu flickers.",
}: Sizes) {
  const payload = buildWebhookEventPayload({
    feedback: {
      ...narratedFeedback,
      description: comment,
      transcript: {
        ...narratedFeedback.transcript,
        sentences:
          sentence === null
            ? []
            : [{ text: sentence, startedAt: 0, endedAt: 1_200 }],
      },
    },
    event: {
      id: "evt_1",
      type: "feedback.created",
      occurredAt: new Date("2026-03-04T05:06:07.000Z"),
    },
    screenshotUrl: null,
    baseUrl: "https://app.example.com",
  });
  // A narrated Recording's trail is `null` in the listing shape; set one here
  // so every stage has something to remove.
  return {
    ...payload,
    data: {
      ...payload.data,
      feedback: {
        ...payload.data.feedback,
        diagnosticTrail:
          diagnosticTrail === null
            ? null
            : { console: [{ message: diagnosticTrail }], network: [] },
        metadata: metadata === null ? null : { note: metadata },
      },
    },
  } as typeof payload;
}

function bytesOf(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

describe("reduceWebhookEventPayload", () => {
  it("returns a payload under the ceiling unchanged, with nothing omitted", () => {
    const payload = payloadWith({});
    const reduced = reduceWebhookEventPayload(payload);
    expect(reduced).toBe(payload);
    expect(reduced.omitted).toStrictEqual([]);
  });

  it("removes the Diagnostic Trail first and stops once the body fits", () => {
    const payload = payloadWith({ diagnosticTrail: "x".repeat(CEILING) });
    const reduced = reduceWebhookEventPayload(payload);
    expect(reduced.omitted).toStrictEqual(["diagnosticTrail"]);
    expect(reduced.data.feedback).toStrictEqual({
      ...payload.data.feedback,
      diagnosticTrail: null,
    });
  });

  it("removes the Widget's metadata next, keeping the Custom metadata", () => {
    const payload = payloadWith({
      diagnosticTrail: "x".repeat(LARGE),
      metadata: "x".repeat(CEILING),
    });
    const reduced = reduceWebhookEventPayload(payload);
    expect(reduced.omitted).toStrictEqual(["diagnosticTrail", "metadata"]);
    expect(reduced.data.feedback).toStrictEqual({
      ...payload.data.feedback,
      diagnosticTrail: null,
      metadata: null,
    });
  });

  it("empties the transcript sentences next, keeping its state, language and first sentence", () => {
    const payload = payloadWith({
      diagnosticTrail: "x".repeat(LARGE),
      metadata: "x".repeat(LARGE),
      sentence: "x".repeat(CEILING),
    });
    const reduced = reduceWebhookEventPayload(payload);
    expect(reduced.omitted).toStrictEqual([
      "diagnosticTrail",
      "metadata",
      "recording.transcript.sentences",
    ]);
    expect(reduced.data.feedback).toMatchObject({
      diagnosticTrail: null,
      metadata: null,
      customMetadata: { userId: "user_42" },
      recording: {
        firstSentence: "The menu flickers.",
        transcript: { state: "ready", language: "en", sentences: [] },
      },
    });
  });

  it("reduces the Feedback to its id, Status and URL last, naming only `feedback`", () => {
    const reduced = reduceWebhookEventPayload(
      payloadWith({
        comment: "x".repeat(CEILING),
        diagnosticTrail: "x".repeat(LARGE),
      }),
    );
    expect(reduced.omitted).toStrictEqual(["feedback"]);
    expect(reduced.data.feedback).toStrictEqual({
      id: "feedback_3",
      status: "new",
      url: "https://app.example.com/inbox?feedbackId=feedback_3",
    });
    expect(reduced).toMatchObject({
      id: "evt_1",
      type: "feedback.created",
      project: { id: "project_1", name: "Client site" },
    });
  });

  it("skips a stage with nothing to remove and does not name it", () => {
    const reduced = reduceWebhookEventPayload(
      payloadWith({ diagnosticTrail: null, metadata: "x".repeat(CEILING) }),
    );
    expect(reduced.omitted).toStrictEqual(["metadata"]);
  });

  it("measures in UTF-8 bytes, not in characters", () => {
    // Two bytes per character: under the ceiling in characters, over in bytes.
    const payload = payloadWith({ diagnosticTrail: "é".repeat(LARGE) });
    expect(JSON.stringify(payload).length).toBeLessThan(CEILING);
    expect(bytesOf(payload)).toBeGreaterThan(CEILING);

    expect(reduceWebhookEventPayload(payload).omitted).toStrictEqual([
      "diagnosticTrail",
    ]);
  });

  it("always returns a body within the ceiling", () => {
    const reduced = reduceWebhookEventPayload(
      payloadWith({
        comment: "x".repeat(CEILING),
        diagnosticTrail: "x".repeat(LARGE),
        metadata: "x".repeat(LARGE),
        sentence: "x".repeat(LARGE),
      }),
    );
    expect(bytesOf(reduced)).toBeLessThanOrEqual(CEILING);
  });
});
