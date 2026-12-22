import type { WebhookEventType } from "../_types/webhook-event-type";
import type { buildWebhookEventPayload } from "./build-webhook-event-payload";

type BuildWebhookEventPayloadInput = Parameters<
  typeof buildWebhookEventPayload
>[0];

type BuildTestWebhookEventInputOptions = {
  /** One of Payload version 1's two types, frozen. */
  type: Extract<
    WebhookEventType,
    "feedback.created" | "feedback.status_changed"
  >;
  /** The test Webhook event's public id, `evt_test_…`. */
  id: string;
  /** The endpoint's own Organization: the one real id of the envelope. */
  organizationId: string;
  /** The instance URL the dashboard link and the sample Screenshot are built on. */
  baseUrl: string;
  now: Date;
};

const SAMPLE_FEEDBACK_ID = "feedback_sample";
const SAMPLE_PROJECT = { id: "project_sample", name: "Sample project" };
const SAMPLE_PAGE_URL = "https://example.com/pricing";

/**
 * The payload builder's input for a test Webhook event: a fictitious Feedback
 * about a page, with an element Selection, a Diagnostic Trail and Custom
 * metadata, so every key a no-code tool maps carries a value of its real
 * kind. Fed to the real builder, so a test event cannot drift from the real
 * shape.
 */
export function buildTestWebhookEventInput({
  type,
  id,
  organizationId,
  baseUrl,
  now,
}: BuildTestWebhookEventInputOptions): BuildWebhookEventPayloadInput {
  const at = now.getTime();
  const feedback = {
    id: SAMPLE_FEEDBACK_ID,
    status: "new",
    description: "The Subscribe button does nothing when clicked.",
    videoId: null,
    startMs: null,
    endMs: null,
    frameX: null,
    frameY: null,
    frameWidth: null,
    frameHeight: null,
    pageUrl: SAMPLE_PAGE_URL,
    selector: "#pricing > .plan-pro > button",
    clickX: 64,
    clickY: 18,
    viewportWidth: 1440,
    viewportHeight: 900,
    browserName: "Chrome",
    browserVersion: "131",
    os: "macOS",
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
          timestamp: at - 2_000,
        },
      ],
      network: [
        {
          method: "POST",
          url: "https://example.com/api/subscribe",
          status: 500,
          duration: 182,
          timestamp: at - 2_200,
        },
      ],
    },
    customMetadata: { userId: "user_sample", release: "1.4.0", beta: true },
    reviewer: { name: "Sample Reviewer" },
    createdAt: now,
    // As on a Feedback with no Recording.
    recordingId: null,
    recordingDurationMs: null,
    recordingFormatVersion: null,
    recordingSteps: null,
    recordingStepsVersion: null,
    recordingForm: null,
    transcript: null,
    project: { ...SAMPLE_PROJECT, organizationId },
    video: null,
  };

  return {
    feedback,
    event:
      type === "feedback.status_changed"
        ? {
            id,
            type,
            occurredAt: now,
            status: "in_progress",
            previousStatus: "new",
            actor: "user",
          }
        : { id, type, occurredAt: now },
    // No stored object to sign: a static image the instance serves to anyone.
    screenshotUrl: `${baseUrl}/logo.png`,
    baseUrl,
  };
}
