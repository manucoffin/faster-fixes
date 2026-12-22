import type { serializeFeedback } from "@/server/api-v2/routes/feedback-schema";

/** A Feedback as the API's read hands it to its serializer, for tests. */
export type ApiFeedbackRead = Parameters<typeof serializeFeedback>[0];

const CREATED_AT = new Date(Date.UTC(2026, 11, 4, 11, 58));
const UPDATED_AT = new Date(Date.UTC(2026, 11, 4, 11, 59));
const RECORDING_URL = "https://assets.example.test/recording?signed";

/** A page Feedback with an Attachment, triage fields and a Diagnostic Trail. */
export function buildPageFeedbackRead(): ApiFeedbackRead {
  return {
    item: {
      id: "feedback_1",
      status: "new",
      description: "The submit button does nothing",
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
      screenshotUrl: "https://assets.example.test/screenshot?signed",
      metadata: { source: "widget" },
      diagnosticTrail: {
        console: [
          {
            level: "error",
            message: "Uncaught TypeError",
            timestamp: Date.UTC(2026, 11, 4, 11, 57),
          },
        ],
        network: [],
      },
      customMetadata: { plan: "pro" },
      reviewerName: "Dana",
      createdAt: CREATED_AT,
      recording: null,
    },
    project: { id: "project_1", name: "Storefront" },
    reviewer: { id: "reviewer_1", name: "Dana" },
    assignee: { id: "member_1", name: "Alex Martin" },
    labels: [{ id: "label_1", name: "Bug" }],
    priority: "high",
    dueDate: "2026-12-20",
    updatedAt: UPDATED_AT,
    awaitingReplySince: null,
    feedbackLinkParts: {
      feedbackId: "feedback_1",
      reviewerId: "reviewer_1",
      linkGeneration: "generation_1",
    },
    attachments: [
      {
        id: "attachment_1",
        filename: "brief.pdf",
        contentType: "application/pdf",
        size: 182044,
        state: "ready",
        feedbackId: "feedback_1",
        commentId: null,
        url: "https://assets.example.test/brief.pdf?signed",
        urlExpiresAt: new Date(Date.UTC(2026, 11, 4, 12, 5)),
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      },
    ],
  };
}

/** A Feedback on a Video, at an instant and a point of the frame. */
export function buildVideoFeedbackRead(): ApiFeedbackRead {
  const page = buildPageFeedbackRead();
  return {
    ...page,
    item: {
      ...page.item,
      id: "feedback_2",
      description: "The logo flickers here",
      videoId: "video_1",
      pageUrl: null,
      selection: {
        startMs: 4200,
        endMs: null,
        point: { x: 0.5, y: 0.25 },
        area: null,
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
    },
    assignee: null,
    labels: [],
    priority: null,
    dueDate: null,
    feedbackLinkParts: null,
    attachments: [],
  };
}

/** A Feedback given as a narrated Recording, its transcript ready. */
export function buildNarratedFeedbackRead(): ApiFeedbackRead {
  const page = buildPageFeedbackRead();
  return {
    ...page,
    item: {
      ...page.item,
      id: "feedback_3",
      description: "",
      selector: null,
      clickX: null,
      clickY: null,
      diagnosticTrail: null,
      recording: {
        durationMs: 12000,
        startedAt: Date.UTC(2026, 11, 4, 11, 56),
        endedAt: Date.UTC(2026, 11, 4, 11, 56, 12),
        readable: true,
        steps: [
          {
            type: "click",
            timestamp: Date.UTC(2026, 11, 4, 11, 56, 5),
            offsetMs: -7000,
            label: "Save",
            selector: "#save",
            detail: null,
          },
        ],
        url: RECORDING_URL,
        form: "narrated",
        transcript: {
          state: "ready",
          language: "en",
          sentences: [
            {
              text: "The save button does nothing.",
              startedAt: Date.UTC(2026, 11, 4, 11, 56, 2),
              endedAt: Date.UTC(2026, 11, 4, 11, 56, 6),
            },
          ],
        },
      },
    },
    awaitingReplySince: new Date(Date.UTC(2026, 11, 4, 12)),
    attachments: [],
  };
}
