import { describe, expect, it } from "vitest";
import { buildTestWebhookEventInput } from "./build-test-webhook-event-input";
import { buildWebhookEventPayload } from "./build-webhook-event-payload";

const BASE_URL = "https://app.example.com";
const NOW = new Date("2026-03-04T05:06:07.000Z");

function build(
  options: Partial<Parameters<typeof buildTestWebhookEventInput>[0]> = {},
) {
  // The body as a receiver reads it: JSON text, parsed.
  return JSON.parse(
    JSON.stringify(
      buildWebhookEventPayload(
        buildTestWebhookEventInput({
          type: "feedback.created",
          id: "evt_test_1",
          organizationId: "org_1",
          baseUrl: BASE_URL,
          now: NOW,
          ...options,
        }),
      ),
    ),
  ) as unknown;
}

const sampleFeedbackJson = {
  id: "feedback_sample",
  status: "new",
  comment: "The Subscribe button does nothing when clicked.",
  videoId: null,
  pageUrl: "https://example.com/pricing",
  selection: null,
  selector: "#pricing > .plan-pro > button",
  clickX: 64,
  clickY: 18,
  viewportWidth: 1440,
  viewportHeight: 900,
  browserName: "Chrome",
  browserVersion: "131",
  os: "macOS",
  screenshotUrl: "https://app.example.com/logo.png",
  metadata: {
    selection: {
      viewport: { width: 1440, height: 900 },
      element: { left: 620, top: 480, width: 200, height: 44 },
      click: { x: 64, y: 18 },
    },
  },
  diagnosticTrail: {
    console: [
      {
        level: "error",
        message:
          "TypeError: Cannot read properties of undefined (reading 'id')",
        timestamp: NOW.getTime() - 2_000,
      },
    ],
    network: [
      {
        method: "POST",
        url: "https://example.com/api/subscribe",
        status: 500,
        duration: 182,
        timestamp: NOW.getTime() - 2_200,
      },
    ],
  },
  customMetadata: { userId: "user_sample", release: "1.4.0", beta: true },
  reviewerName: "Sample Reviewer",
  createdAt: "2026-03-04T05:06:07.000Z",
  recording: null,
  video: null,
  url: "https://app.example.com/inbox?feedbackId=feedback_sample",
};

describe("buildTestWebhookEventInput", () => {
  it("builds a Feedback created on a fictitious page Feedback of the real Organization", () => {
    expect(build()).toStrictEqual({
      id: "evt_test_1",
      type: "feedback.created",
      createdAt: "2026-03-04T05:06:07.000Z",
      organization: { id: "org_1" },
      project: { id: "project_sample", name: "Sample project" },
      data: { feedback: sampleFeedbackJson },
      omitted: [],
    });
  });

  it("builds a Status changed with a previous Status that differs and a user actor", () => {
    expect(build({ type: "feedback.status_changed" })).toStrictEqual({
      id: "evt_test_1",
      type: "feedback.status_changed",
      createdAt: "2026-03-04T05:06:07.000Z",
      organization: { id: "org_1" },
      project: { id: "project_sample", name: "Sample project" },
      data: {
        feedback: { ...sampleFeedbackJson, status: "in_progress" },
        previousStatus: "new",
        actor: "user",
      },
      omitted: [],
    });
  });

  it("is the same at every send, the time and the Organization id excepted", () => {
    const later = new Date("2026-05-06T07:08:09.000Z");
    const shifted = build({ organizationId: "org_2", now: later });
    const shiftedTrail = {
      console: [
        {
          ...sampleFeedbackJson.diagnosticTrail.console[0],
          timestamp: later.getTime() - 2_000,
        },
      ],
      network: [
        {
          ...sampleFeedbackJson.diagnosticTrail.network[0],
          timestamp: later.getTime() - 2_200,
        },
      ],
    };

    expect(build()).toStrictEqual(build());
    expect(shifted).toStrictEqual({
      id: "evt_test_1",
      type: "feedback.created",
      createdAt: "2026-05-06T07:08:09.000Z",
      organization: { id: "org_2" },
      project: { id: "project_sample", name: "Sample project" },
      data: {
        feedback: {
          ...sampleFeedbackJson,
          diagnosticTrail: shiftedTrail,
          createdAt: "2026-05-06T07:08:09.000Z",
        },
      },
      omitted: [],
    });
  });
});
