import { mergeRecordingTimeline } from "@/app/_domains/feedback";
import { describe, expect, it } from "vitest";
import {
  formatIssueBodyContent,
  toIssueTimeline,
} from "../github/format-issue-body";
import {
  type FeedbackForTrelloCard,
  formatTrelloCardDescription,
  formatTrelloCardName,
  TRELLO_DESCRIPTION_MAX_CHARACTERS,
} from "./format-card-description";

const dashboardUrl = "https://app.example.com/inbox?feedback=fb_1";

const feedback: FeedbackForTrelloCard = {
  id: "fb_1",
  description: "The save button does nothing",
  pageUrl: "https://example.com/settings",
  selector: "#save",
  clickX: 12,
  clickY: 34,
  browserName: "Chrome",
  browserVersion: "130",
  os: "macOS",
  viewportWidth: 1280,
  viewportHeight: 720,
  reviewerName: "Ada",
  metadata: null,
  diagnosticTrail: {
    console: [{ level: "error", message: "Save failed", timestamp: 0 }],
    network: [],
  },
  customMetadata: { plan: "pro" },
  projectId: "project_1",
  dashboardUrl,
};

describe("formatTrelloCardDescription", () => {
  it("carries the page Feedback's context and ends with the dashboard link", () => {
    const description = formatTrelloCardDescription(feedback);

    expect(description.startsWith("> The save button does nothing")).toBe(true);
    expect(description).toContain(
      "**Page:** [example.com/settings](https://example.com/settings)",
    );
    expect(description).toContain("`#save` · at (12, 34)");
    expect(description).toContain("Chrome 130 · macOS · 1280 × 720");
    expect(description).toContain("Submitted by Ada");
    expect(description).toContain("plan: pro");
    expect(description).toContain("Save failed");
    expect(description.endsWith(`[View in dashboard](${dashboardUrl})`)).toBe(
      true,
    );
  });

  it("describes an area Selection with an Area and an Inside line, with no click point", () => {
    const description = formatTrelloCardDescription({
      ...feedback,
      selector: "#hero",
      clickX: null,
      clickY: null,
      metadata: {
        reactComponentPath: "App > Hero",
        selection: {
          viewport: { width: 1280, height: 720 },
          area: { left: 40, top: 120, width: 320, height: 180 },
        },
      },
    });

    expect(description).toContain(
      "**Area:** 320 × 180 at (40, 120) in a 1280 × 720 viewport\n**Inside:** `App > Hero` · `#hero`",
    );
    expect(description).not.toContain("**Element:**");
  });

  it("never embeds a Screenshot URL", () => {
    expect(formatTrelloCardDescription(feedback)).not.toContain("![");
  });

  it("links the Recording player when a Recording exists", () => {
    const description = formatTrelloCardDescription({
      ...feedback,
      recording: {
        form: "automatic",
        startedAt: null,
        playerUrl: "https://app.example.com/inbox?feedback=fb_1&player=1",
        durationMs: 12_000,
        timeline: null,
      },
    });

    expect(description).toContain(
      "**Recording:** [Play in Faster Fixes](https://app.example.com/inbox?feedback=fb_1&player=1) · 12 s",
    );
  });

  it("describes a Video Feedback by its Video and links the dashboard Video page only", () => {
    const videoDashboardUrl =
      "https://app.example.com/videos/video_1?feedback=fb_1";
    const description = formatTrelloCardDescription({
      ...feedback,
      pageUrl: null,
      selector: null,
      dashboardUrl: videoDashboardUrl,
      videoId: "video_1",
      videoTitle: "Launch film",
      startMs: 5_000,
      endMs: null,
    });

    expect(description).toContain("**Video:** Launch film");
    expect(description).not.toContain("**Page:**");
    expect(description).not.toContain("/review/");
    expect(
      description.endsWith(`[View in dashboard](${videoDashboardUrl})`),
    ).toBe(true);
  });

  it("truncates a very long Diagnostic Trail to Trello's limit and keeps the dashboard link", () => {
    const description = formatTrelloCardDescription({
      ...feedback,
      diagnosticTrail: {
        console: Array.from({ length: 2_000 }, (_, index) => ({
          level: "error" as const,
          message: `Request ${index} failed with a long explanation`,
          timestamp: index,
        })),
        network: [],
      },
    });

    expect(description.length).toBeLessThanOrEqual(
      TRELLO_DESCRIPTION_MAX_CHARACTERS,
    );
    expect(description).toContain(
      "_Truncated. The full report is in the dashboard._",
    );
    expect(description.endsWith(`[View in dashboard](${dashboardUrl})`)).toBe(
      true,
    );
  });

  describe("with a Timeline", () => {
    const SELECTION_AT = 1_794_400_060_000;
    const steps = [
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
    const withTimeline = (
      diagnosticTrail: NonNullable<FeedbackForTrelloCard["diagnosticTrail"]>,
    ): FeedbackForTrelloCard => ({
      ...feedback,
      diagnosticTrail,
      recording: {
        form: "automatic",
        startedAt: null,
        playerUrl: "https://app.example.com/inbox?feedback=fb_1&player=1",
        durationMs: 48_000,
        timeline: toIssueTimeline(
          mergeRecordingTimeline({ steps, diagnosticTrail }),
        ),
      },
    });

    it("gives up entries by class and ends on a whole line, with no truncation note", () => {
      const message = "x".repeat(1_000);
      const description = formatTrelloCardDescription(
        withTimeline({
          console: Array.from({ length: 40 }, (_, index) => ({
            level: index % 10 === 0 ? ("error" as const) : ("log" as const),
            message: `${index} ${message}`,
            timestamp: SELECTION_AT - 40_000 + index * 500,
          })),
          network: [],
        }),
      );

      expect(description.length).toBeLessThanOrEqual(
        TRELLO_DESCRIPTION_MAX_CHARACTERS,
      );
      expect(description).not.toContain("Truncated");
      expect(description).toMatch(
        /\n\d+ entries left out\. The full log is in Faster Fixes\.\n/,
      );
      expect(description.match(/`error`/g)).toHaveLength(4);
      expect(description).toContain('click button "Save changes"');
      expect(description).toContain("</details>\n\n[Faster Fixes]");
      expect(description.endsWith(`[View in dashboard](${dashboardUrl})`)).toBe(
        true,
      );
    });

    it("is the shared body and its footer when nothing is cut", () => {
      const small = withTimeline({
        console: [
          { level: "log", message: "ready", timestamp: SELECTION_AT - 1_000 },
        ],
        network: [],
      });

      expect(formatTrelloCardDescription(small)).toBe(
        `${formatIssueBodyContent({ ...small, screenshotUrl: null })}\n\n[Faster Fixes](https://faster-fixes.com) · [View in dashboard](${dashboardUrl})`,
      );
    });

    it("still truncates with its note when the rest alone is too long", () => {
      const description = formatTrelloCardDescription({
        ...withTimeline({ console: [], network: [] }),
        customMetadata: {
          notes: "y".repeat(TRELLO_DESCRIPTION_MAX_CHARACTERS),
        },
      });

      expect(description.length).toBeLessThanOrEqual(
        TRELLO_DESCRIPTION_MAX_CHARACTERS,
      );
      expect(description).toContain(
        "_Truncated. The full report is in the dashboard._",
      );
    });
  });

  it("leaves a description under the limit untouched", () => {
    expect(formatTrelloCardDescription(feedback)).not.toContain("Truncated");
  });
});

describe("formatTrelloCardName", () => {
  it("flattens the description to one line", () => {
    expect(formatTrelloCardName({ description: "Broken\nsave  button" })).toBe(
      "Broken save button",
    );
  });

  it("names a narrated Recording whose note is empty", () => {
    expect(
      formatTrelloCardName({ description: "", recordingDurationMs: 108_000 }),
    ).toBe("Narrated recording, 1 min 48 s");
  });

  it("keeps the note over the first sentence", () => {
    expect(
      formatTrelloCardName({
        description: "The save button does nothing",
        recordingDurationMs: 108_000,
        firstSentence: "So I clicked save.",
      }),
    ).toBe("The save button does nothing");
  });

  it("takes the first sentence when the note is empty, with no quotes", () => {
    expect(
      formatTrelloCardName({
        description: "",
        recordingDurationMs: 108_000,
        firstSentence: "So I clicked save.",
      }),
    ).toBe("So I clicked save.");
  });

  it("cuts a long first sentence at 80 characters", () => {
    expect(
      formatTrelloCardName({
        description: "",
        recordingDurationMs: 108_000,
        firstSentence:
          "So when I click on the save button at the bottom of the settings page nothing happens at all",
      }),
    ).toBe(
      "So when I click on the save button at the bottom of the settings page nothing...",
    );
  });

  it("names a removed Recording with no note", () => {
    expect(
      formatTrelloCardName({ description: "", recordingDurationMs: null }),
    ).toBe("Narrated recording");
  });
});

describe("formatTrelloCardDescription with a narrated Recording", () => {
  const STARTED_AT = 1_794_400_000_000;
  const ENDED_AT = STARTED_AT + 300_000;
  const steps = [
    {
      type: "load" as const,
      timestamp: STARTED_AT,
      offsetMs: -300_000,
      label: "Page load",
      selector: null,
      detail: null,
    },
  ];
  const narrated = (
    diagnosticTrail: NonNullable<FeedbackForTrelloCard["diagnosticTrail"]>,
  ): FeedbackForTrelloCard => ({
    ...feedback,
    description: "",
    diagnosticTrail,
    recording: {
      form: "narrated",
      startedAt: STARTED_AT,
      playerUrl: "https://app.example.com/inbox?feedback=fb_1&player=1",
      durationMs: 300_000,
      timeline: toIssueTimeline(
        mergeRecordingTimeline({
          form: "narrated",
          steps,
          diagnosticTrail,
          endedAt: ENDED_AT,
        }),
      ),
    },
  });

  it("is the GitHub body without the Screenshot, footer apart", () => {
    const card = narrated({
      console: [
        {
          level: "error",
          message: "Save failed",
          timestamp: STARTED_AT + 1_000,
        },
      ],
      network: [],
    });
    const description = formatTrelloCardDescription(card);

    expect(description).toContain(
      "**Narrated recording:** [Play in Faster Fixes](https://app.example.com/inbox?feedback=fb_1&player=1) · 5 min",
    );
    expect(description).not.toContain("**Element:**");
    expect(
      description.startsWith(
        formatIssueBodyContent({ ...card, screenshotUrl: null }),
      ),
    ).toBe(true);
  });

  it("fits a busy five-minute Recording by class and ends on a whole line", () => {
    const message = "x".repeat(1_000);
    const description = formatTrelloCardDescription(
      narrated({
        console: Array.from({ length: 60 }, (_, index) => ({
          level: index % 2 === 0 ? ("warn" as const) : ("log" as const),
          message: `${index} ${message}`,
          timestamp: STARTED_AT + index * 5_000,
        })),
        network: [],
      }),
    );

    expect(description.length).toBeLessThanOrEqual(
      TRELLO_DESCRIPTION_MAX_CHARACTERS,
    );
    expect(description).not.toContain("Truncated");
    expect(description).not.toContain("`log`");
    expect(description).toMatch(
      /\n\d+ entries left out\. The full log is in Faster Fixes\.\n/,
    );
    expect(description).toContain(
      "Steps, errors, warnings and failed requests. The full log is in Faster Fixes.\n\n</details>",
    );
    expect(description).toContain("Page load");
  });

  it("fits a removed Recording's busy Trail by class and ends on a whole line", () => {
    const message = "x".repeat(1_000);
    const description = formatTrelloCardDescription({
      ...narrated({
        console: Array.from({ length: 60 }, (_, index) => ({
          level: index % 2 === 0 ? ("warn" as const) : ("log" as const),
          message: `${index} ${message}`,
          timestamp: STARTED_AT + index * 5_000,
        })),
        network: [],
      }),
      recording: null,
      narratedRecordingRemoved: true,
    });

    expect(description.length).toBeLessThanOrEqual(
      TRELLO_DESCRIPTION_MAX_CHARACTERS,
    );
    expect(description).not.toContain("Truncated");
    expect(description).not.toContain("**Narrated recording:**");
    expect(description).not.toContain("`log`");
    expect(description).toMatch(
      /<summary>Diagnostics \(\d+ console, 0 network\)<\/summary>\n\n\d+ entries left out\. The full log is in Faster Fixes\.\n/,
    );
    expect(description).toContain(
      "Errors, warnings and failed requests. The full log is in Faster Fixes.\n\n</details>",
    );
  });
});
