const noRecording = {
  recordingId: null,
  recordingDurationMs: null,
  recordingFormatVersion: null,
  recordingSteps: null,
  recordingStepsVersion: null,
  recordingForm: null,
  transcript: null,
};

/** A page Feedback as the version 1 payload builder reads it. */
export const pageFeedback = {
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

export const sentences = [
  { text: "The menu flickers.", startedAt: 0, endedAt: 1_200 },
  { text: "Then it closes.", startedAt: 1_200, endedAt: 2_400 },
];

/** The same Feedback holding a narrated Recording with a ready transcript. */
export const narratedFeedback = {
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
