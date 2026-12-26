import { mergeRecordingTimeline } from "@/app/_domains/feedback";
import type { DiagnosticTrail } from "@fasterfixes/core";
import {
  type FeedbackForIssue,
  toIssueTimeline,
} from "./github/format-issue-body";
import type { FeedbackForJiraIssue } from "./jira/format-issue-adf";

/** What both the GitHub and the Jira formatter read. */
type IssueFeedback = FeedbackForIssue & FeedbackForJiraIssue;

/** A page Feedback with a click Selection and one console error. */
export const feedback: IssueFeedback = {
  id: "fb_1",
  description: "The save button does nothing",
  pageUrl: "https://example.com/settings",
  selector: "#save",
  clickX: null,
  clickY: null,
  browserName: "Chrome",
  browserVersion: "130",
  os: "macOS",
  viewportWidth: 1280,
  viewportHeight: 720,
  screenshotUrl: null,
  reviewerName: "Ada",
  metadata: null,
  diagnosticTrail: {
    console: [{ level: "error", message: "Save failed", timestamp: 0 }],
    network: [],
  },
  projectId: "proj_1",
  dashboardUrl: "https://app.example.com/inbox?feedback=fb_1",
};

/** A video Feedback at one instant, with a point. */
export const videoFeedback: IssueFeedback = {
  ...feedback,
  description: "The logo jumps when the menu opens",
  pageUrl: null,
  selector: null,
  viewportWidth: null,
  viewportHeight: null,
  screenshotUrl: "https://cdn.example.com/frame.jpg?X-Amz-Expires=3600",
  reviewerName: "Curious Otter",
  metadata: { reactComponentPath: "App > Header" },
  customMetadata: { plan: "pro" },
  dashboardUrl: "https://app.example.com/videos/vid_1?feedbackId=fb_1",
  videoId: "vid_1",
  videoTitle: "Homepage walkthrough v1",
  startMs: 12340,
  endMs: null,
  frameX: 0.42,
  frameY: 0.61,
  frameWidth: null,
  frameHeight: null,
};

export const SELECTION_AT = 1_794_400_060_000;

export const steps = [
  {
    type: "click" as const,
    timestamp: SELECTION_AT - 12_400,
    offsetMs: -12_400,
    label: 'button "Save changes"',
    selector: "form.settings > button.primary",
    detail: null,
  },
  {
    type: "selection" as const,
    timestamp: SELECTION_AT,
    offsetMs: 0,
    label: 'button "Save changes"',
    selector: "#save",
    detail: null,
  },
];

export const withTrail: IssueFeedback = {
  ...feedback,
  screenshotUrl: "https://cdn.example.com/shot.png",
  diagnosticTrail: {
    console: [
      {
        level: "error",
        message: "Save failed",
        timestamp: SELECTION_AT - 11_000,
      },
    ],
    network: [
      {
        method: "POST",
        url: "https://example.com/api/settings",
        status: 500,
        duration: 120,
        timestamp: SELECTION_AT - 12_000,
      },
    ],
  },
};

export const playerUrl =
  "https://app.example.com/inbox?feedbackId=fb_1&player=true";
/** The automatic Recording of `withTrail`. */
export const recording = {
  form: "automatic" as const,
  playerUrl,
  durationMs: 48_300,
  startedAt: null,
  timeline: toIssueTimeline(
    mergeRecordingTimeline({
      steps,
      diagnosticTrail: withTrail.diagnosticTrail,
    }),
  ),
};

/** A Timeline of 40 console entries of `message`, every tenth an error. */
export function fortyMessageTimeline(message: string) {
  return toIssueTimeline(
    mergeRecordingTimeline({
      steps,
      diagnosticTrail: {
        console: Array.from({ length: 40 }, (_, index) => ({
          level: index % 10 === 0 ? ("error" as const) : ("log" as const),
          message,
          timestamp: SELECTION_AT - 40_000 + index * 1_000,
        })),
        network: [],
      },
    }),
  );
}

/** A Timeline of 30 numbered warnings of `message` and one plain request. */
export function overflowingTimeline(message: string) {
  return toIssueTimeline(
    mergeRecordingTimeline({
      steps,
      diagnosticTrail: {
        console: Array.from({ length: 30 }, (_, index) => ({
          level: "warn" as const,
          message: `${index} ${message}`,
          timestamp: SELECTION_AT - 40_000 + index * 1_000,
        })),
        network: [
          {
            method: "GET",
            url: "https://example.com/api/ok",
            status: 200,
            duration: 10,
            timestamp: SELECTION_AT - 1_000,
          },
        ],
      },
    }),
  );
}

export const STARTED_AT = 1_794_400_000_000;
export const ENDED_AT = STARTED_AT + 108_000;
const narratedSteps = [
  {
    type: "load" as const,
    timestamp: STARTED_AT,
    offsetMs: STARTED_AT - ENDED_AT,
    label: "Page load",
    selector: null,
    detail: null,
  },
  {
    type: "click" as const,
    timestamp: STARTED_AT + 5_000,
    offsetMs: STARTED_AT + 5_000 - ENDED_AT,
    label: 'button "Save changes"',
    selector: "form.settings > button.primary",
    detail: null,
  },
];
export const narratedTrail = {
  console: [
    {
      level: "warn" as const,
      message: "Deprecated prop",
      timestamp: STARTED_AT - 2_000,
    },
    {
      level: "error" as const,
      message: "Save failed",
      timestamp: STARTED_AT + 6_000,
      count: 3,
    },
    {
      level: "log" as const,
      message: "rendered",
      timestamp: STARTED_AT + 7_000,
    },
  ],
  network: [
    {
      method: "GET",
      url: "https://example.com/api/ok",
      status: 200,
      duration: 10,
      timestamp: STARTED_AT + 5_500,
    },
    {
      method: "POST",
      url: "https://example.com/api/settings",
      status: 500,
      duration: 120,
      timestamp: STARTED_AT + 6_500,
    },
  ],
};
export function narratedTimeline(diagnosticTrail: DiagnosticTrail) {
  return toIssueTimeline(
    mergeRecordingTimeline({
      form: "narrated",
      steps: narratedSteps,
      diagnosticTrail,
      endedAt: ENDED_AT,
    }),
  );
}

/** A narrated Feedback with no note and no Selection. */
export const narratedFeedback = {
  ...feedback,
  description: "",
  selector: null,
  diagnosticTrail: narratedTrail,
  recording: {
    form: "narrated",
    playerUrl,
    durationMs: 108_000,
    startedAt: STARTED_AT,
    timeline: narratedTimeline(narratedTrail),
  },
} satisfies IssueFeedback;

/** `narratedFeedback`'s Timeline with a transcript sentence, which its type refuses. */
export const timelineWithSentence = {
  ...narratedFeedback.recording.timeline,
  entries: [
    ...narratedFeedback.recording.timeline.entries,
    {
      kind: "voice",
      sentence: {
        text: "The save button does nothing",
        startedAt: STARTED_AT + 4_000,
        endedAt: STARTED_AT + 6_000,
      },
      timestamp: STARTED_AT + 4_000,
      offsetMs: STARTED_AT + 4_000 - ENDED_AT,
    },
  ],
};
