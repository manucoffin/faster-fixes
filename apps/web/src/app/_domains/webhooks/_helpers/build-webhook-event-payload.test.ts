import { describe, expect, it } from "vitest";
import { buildTestWebhookEventInput } from "./build-test-webhook-event-input";
import { buildWebhookEventPayload } from "./build-webhook-event-payload";

function keysOf(value: object) {
  return Object.keys(value).sort();
}

const BASE_URL = "https://app.example.com";
const SCREENSHOT_URL = "https://assets.example.test/signed";
const OCCURRED_AT = new Date("2026-03-04T05:06:07.000Z");

const noRecording = {
  recordingId: null,
  recordingDurationMs: null,
  recordingFormatVersion: null,
  recordingSteps: null,
  recordingStepsVersion: null,
  recordingForm: null,
  transcript: null,
};

const pageFeedback = {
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
  metadata: { source: "widget" },
  diagnosticTrail: { console: [], network: [] },
  customMetadata: { userId: "user_42" },
  reviewer: { name: "Dana" },
  createdAt: new Date("2026-01-02T03:04:05.000Z"),
  ...noRecording,
  project: { id: "project_1", name: "Client site", organizationId: "org_1" },
  video: null,
};

const videoFeedback = {
  ...pageFeedback,
  id: "feedback_2",
  description: "The logo jumps when the menu opens",
  videoId: "video_1",
  startMs: 12_340,
  endMs: null,
  frameX: 0.1,
  frameY: 0.2,
  frameWidth: 0.3,
  frameHeight: 0.4,
  pageUrl: null,
  selector: null,
  clickX: null,
  clickY: null,
  viewportWidth: null,
  viewportHeight: null,
  browserName: null,
  browserVersion: null,
  os: null,
  video: { id: "video_1", title: "Launch teaser" },
};

const sentences = [
  { text: "The menu flickers.", startedAt: 0, endedAt: 1_200 },
  { text: "Then it closes.", startedAt: 1_200, endedAt: 2_400 },
];

const narratedFeedback = {
  ...pageFeedback,
  id: "feedback_3",
  description: "",
  recordingId: "recording_1",
  recordingDurationMs: 4_000,
  recordingFormatVersion: 1,
  recordingForm: "narrated",
  transcript: {
    state: "ready",
    language: "en",
    sentences,
    firstSentence: "The menu flickers.",
  },
};

const createdEvent = {
  id: "evt_1",
  type: "feedback.created" as const,
  occurredAt: OCCURRED_AT,
};

function statusChangedEvent(
  overrides: Partial<{
    status: "new" | "in_progress" | "resolved" | "archived";
    previousStatus: "new" | "in_progress" | "resolved" | "archived";
    actor: "user" | "agent" | "tracker";
  }> = {},
) {
  return {
    id: "evt_2",
    type: "feedback.status_changed" as const,
    occurredAt: OCCURRED_AT,
    status: "resolved" as const,
    previousStatus: "new" as const,
    actor: "user" as const,
    ...overrides,
  };
}

/** The `data.feedback` every page case shares; each test spells out the rest. */
const pageFeedbackJson = {
  id: "feedback_1",
  status: "new",
  comment: "The submit button does nothing",
  videoId: null,
  pageUrl: "https://client.test/checkout",
  selection: null,
  selector: "#submit",
  clickX: 12,
  clickY: 34,
  viewportWidth: 1280,
  viewportHeight: 800,
  browserName: "Chrome",
  browserVersion: "120",
  os: "macOS",
  screenshotUrl: SCREENSHOT_URL,
  metadata: { source: "widget" },
  diagnosticTrail: { console: [], network: [] },
  customMetadata: { userId: "user_42" },
  reviewerName: "Dana",
  createdAt: "2026-01-02T03:04:05.000Z",
  recording: null,
  video: null,
  url: "https://app.example.com/inbox?feedbackId=feedback_1",
};

function build(
  feedback: Parameters<typeof buildWebhookEventPayload>[0]["feedback"],
  event: Parameters<typeof buildWebhookEventPayload>[0]["event"],
  screenshotUrl: string | null = SCREENSHOT_URL,
) {
  // The body as a receiver reads it: JSON text, parsed.
  return JSON.parse(
    JSON.stringify(
      buildWebhookEventPayload({
        feedback,
        event,
        screenshotUrl,
        baseUrl: BASE_URL,
      }),
    ),
  ) as unknown;
}

describe("buildWebhookEventPayload", () => {
  it("publishes a page Feedback created", () => {
    expect(build(pageFeedback, createdEvent)).toStrictEqual({
      id: "evt_1",
      type: "feedback.created",
      createdAt: "2026-03-04T05:06:07.000Z",
      organization: { id: "org_1" },
      project: { id: "project_1", name: "Client site" },
      data: { feedback: pageFeedbackJson },
      omitted: [],
    });
  });

  it("publishes a video Feedback created, with its Video and no page context", () => {
    expect(build(videoFeedback, createdEvent, null)).toStrictEqual({
      id: "evt_1",
      type: "feedback.created",
      createdAt: "2026-03-04T05:06:07.000Z",
      organization: { id: "org_1" },
      project: { id: "project_1", name: "Client site" },
      data: {
        feedback: {
          id: "feedback_2",
          status: "new",
          comment: "The logo jumps when the menu opens",
          videoId: "video_1",
          pageUrl: null,
          selection: {
            startMs: 12_340,
            endMs: null,
            point: null,
            area: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 },
          },
          selector: null,
          clickX: null,
          clickY: null,
          viewportWidth: null,
          viewportHeight: null,
          browserName: null,
          browserVersion: null,
          os: null,
          screenshotUrl: null,
          metadata: null,
          diagnosticTrail: null,
          customMetadata: null,
          reviewerName: "Dana",
          createdAt: "2026-01-02T03:04:05.000Z",
          recording: null,
          video: { id: "video_1", title: "Launch teaser" },
          url: "https://app.example.com/videos/video_1?feedbackId=feedback_2",
        },
      },
      omitted: [],
    });
  });

  it("publishes a narrated Recording with its whole transcript next to its first sentence", () => {
    expect(build(narratedFeedback, createdEvent)).toStrictEqual({
      id: "evt_1",
      type: "feedback.created",
      createdAt: "2026-03-04T05:06:07.000Z",
      organization: { id: "org_1" },
      project: { id: "project_1", name: "Client site" },
      data: {
        feedback: {
          ...pageFeedbackJson,
          id: "feedback_3",
          comment: "",
          // A narrated Trail is left to the single-Feedback read.
          diagnosticTrail: null,
          recording: {
            durationMs: 4_000,
            stepCount: null,
            form: "narrated",
            firstSentence: "The menu flickers.",
            transcript: { state: "ready", language: "en", sentences },
          },
          url: "https://app.example.com/inbox?feedbackId=feedback_3",
        },
      },
      omitted: [],
    });
  });

  it("publishes a Status changed with the previous Status and the actor", () => {
    expect(build(pageFeedback, statusChangedEvent())).toStrictEqual({
      id: "evt_2",
      type: "feedback.status_changed",
      createdAt: "2026-03-04T05:06:07.000Z",
      organization: { id: "org_1" },
      project: { id: "project_1", name: "Client site" },
      data: {
        feedback: { ...pageFeedbackJson, status: "resolved" },
        previousStatus: "new",
        actor: "user",
      },
      omitted: [],
    });
  });

  it("publishes none of the triage fields of a Feedback that has them", () => {
    const triaged = {
      ...pageFeedback,
      assigneeId: "member_2",
      priority: 4,
      dueDate: new Date("2026-12-11T00:00:00.000Z"),
      labels: [{ label: { id: "label_1", name: "Bug" } }],
    };
    expect(build(triaged, createdEvent)).toStrictEqual(
      build(pageFeedback, createdEvent),
    );
    expect(build(triaged, statusChangedEvent())).toStrictEqual(
      build(pageFeedback, statusChangedEvent()),
    );
  });

  it("carries no previous Status and no actor on a Feedback created", () => {
    const payload = buildWebhookEventPayload({
      feedback: pageFeedback,
      event: createdEvent,
      screenshotUrl: null,
      baseUrl: BASE_URL,
    });
    expect(Object.keys(payload.data)).toEqual(["feedback"]);
  });

  it("publishes the internal agent as api and a Tracker as tracker, never its name", () => {
    const fromAgent = buildWebhookEventPayload({
      feedback: pageFeedback,
      event: statusChangedEvent({ actor: "agent" }),
      screenshotUrl: null,
      baseUrl: BASE_URL,
    });
    const fromTracker = buildWebhookEventPayload({
      feedback: pageFeedback,
      event: statusChangedEvent({ actor: "tracker" }),
      screenshotUrl: null,
      baseUrl: BASE_URL,
    });
    expect(fromAgent.data).toMatchObject({ actor: "api" });
    expect(fromTracker.data).toMatchObject({ actor: "tracker" });
    expect(JSON.stringify(fromTracker)).not.toMatch(
      /github|linear|jira|trello/i,
    );
  });

  it("publishes Archived as closed, for the Status and the previous Status", () => {
    const archived = buildWebhookEventPayload({
      feedback: pageFeedback,
      event: statusChangedEvent({ status: "archived", previousStatus: "new" }),
      screenshotUrl: null,
      baseUrl: BASE_URL,
    });
    const restored = buildWebhookEventPayload({
      feedback: { ...pageFeedback, status: "archived" },
      event: statusChangedEvent({ status: "new", previousStatus: "archived" }),
      screenshotUrl: null,
      baseUrl: BASE_URL,
    });
    expect(archived.data.feedback.status).toBe("closed");
    expect(restored.data).toMatchObject({
      feedback: { status: "new" },
      previousStatus: "closed",
    });
  });

  it("publishes an Archived Feedback's own Status as closed", () => {
    const payload = buildWebhookEventPayload({
      feedback: { ...pageFeedback, status: "archived" },
      event: createdEvent,
      screenshotUrl: null,
      baseUrl: BASE_URL,
    });
    expect(payload.data.feedback.status).toBe("closed");
  });

  it("publishes the Status the event carries, not a later one the row holds", () => {
    const payload = buildWebhookEventPayload({
      feedback: { ...pageFeedback, status: "archived" },
      event: statusChangedEvent({ status: "in_progress" }),
      screenshotUrl: null,
      baseUrl: BASE_URL,
    });
    expect(payload.data.feedback.status).toBe("in_progress");
  });

  it("publishes a pending transcript as pending, with no sentences", () => {
    const payload = buildWebhookEventPayload({
      feedback: {
        ...narratedFeedback,
        transcript: {
          state: "pending",
          language: null,
          sentences,
          firstSentence: "",
        },
      },
      event: createdEvent,
      screenshotUrl: null,
      baseUrl: BASE_URL,
    });
    expect(payload.data.feedback.recording).toMatchObject({
      firstSentence: null,
      transcript: { state: "pending", language: null, sentences: [] },
    });
  });

  it("is fed by the test event's fictitious Feedback with the keys of a real page Feedback", () => {
    // A key added to the real Feedback fails here until the sample carries it.
    const { feedback: sample } = buildTestWebhookEventInput({
      type: "feedback.created",
      id: "evt_test_1",
      organizationId: "org_1",
      baseUrl: BASE_URL,
      now: OCCURRED_AT,
    });
    expect(keysOf(sample)).toEqual(keysOf(pageFeedback));
    expect(keysOf(sample.project)).toEqual(keysOf(pageFeedback.project));
    expect(keysOf(sample.reviewer)).toEqual(keysOf(pageFeedback.reviewer));
  });

  it("publishes a null transcript for an automatic Recording", () => {
    const payload = buildWebhookEventPayload({
      feedback: { ...narratedFeedback, recordingForm: "automatic" },
      event: createdEvent,
      screenshotUrl: null,
      baseUrl: BASE_URL,
    });
    expect(payload.data.feedback.recording?.transcript).toBeNull();
  });
});
