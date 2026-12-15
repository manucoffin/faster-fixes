import { mergeRecordingTimeline } from "@/app/_domains/feedback";
import { describe, expect, it } from "vitest";
import {
  formatIssueBody,
  formatIssueTitle,
  type IssueTimeline,
  toIssueTimeline,
} from "./format-issue-body";

const feedback: Parameters<typeof formatIssueBody>[0] = {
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

const todaysOutput = [
  "> The save button does nothing",
  "",
  "**Page:** [example.com/settings](https://example.com/settings)",
  "**Element:** `#save`",
  "",
  "<details>",
  "<summary>Environment</summary>",
  "",
  "Chrome 130 · macOS · 1280 × 720",
  "Submitted by Ada",
  "",
  "</details>",
  "",
  "<details>",
  "<summary>Diagnostics (1 console, 0 network)</summary>",
  "",
  "**Console**",
  "",
  "- `error` Save failed",
  "",
  "",
  "</details>",
  "",
  '<sub><a href="https://faster-fixes.com">Faster Fixes</a> · <a href="https://app.example.com/inbox?feedback=fb_1">View in dashboard</a></sub>',
].join("\n");

describe("formatIssueTitle", () => {
  it("keeps a short description as is", () => {
    expect(
      formatIssueTitle({ description: "The save button does nothing" }),
    ).toBe("The save button does nothing");
  });

  it("names a narrated Recording whose note is empty", () => {
    expect(
      formatIssueTitle({ description: "", recordingDurationMs: 108_000 }),
    ).toBe("Narrated recording, 1 min 48 s");
  });

  it("keeps the note over the first sentence", () => {
    expect(
      formatIssueTitle({
        description: "The save button does nothing",
        recordingDurationMs: 108_000,
        firstSentence: "So I clicked save.",
      }),
    ).toBe("The save button does nothing");
  });

  it("takes the first sentence when the note is empty, with no quotes", () => {
    expect(
      formatIssueTitle({
        description: "",
        recordingDurationMs: 108_000,
        firstSentence: "So I clicked save.",
      }),
    ).toBe("So I clicked save.");
  });

  it("cuts a long first sentence at 80 characters", () => {
    expect(
      formatIssueTitle({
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
      formatIssueTitle({ description: "", recordingDurationMs: null }),
    ).toBe("Narrated recording");
  });
});

describe("formatIssueBody", () => {
  it("opens on the page line when the note is empty", () => {
    const body = formatIssueBody({
      ...feedback,
      description: "",
      selector: null,
    });
    expect(body.startsWith("**Page:** [example.com/settings]")).toBe(true);
    expect(body.split("\n").some((line) => line.startsWith(">"))).toBe(false);
  });

  it("quotes the note when there is one", () => {
    expect(
      formatIssueBody(feedback).startsWith("> The save button does nothing\n"),
    ).toBe(true);
  });

  it("renders a collapsible Custom metadata block after Environment, in declared order", () => {
    const body = formatIssueBody({
      ...feedback,
      customMetadata: { userId: "42", plan: "pro", beta: true, team: null },
    });

    expect(body).toBe(
      todaysOutput.replace(
        "</details>\n\n<details>\n<summary>Diagnostics",
        [
          "</details>",
          "",
          "<details>",
          "<summary>Custom metadata</summary>",
          "",
          "- userId: 42",
          "- plan: pro",
          "- beta: true",
          "- team: null",
          "",
          "</details>",
          "",
          "<details>",
          "<summary>Diagnostics",
        ].join("\n"),
      ),
    );
  });

  it.each([
    ["absent", undefined],
    ["null", null],
    ["empty", {}],
  ])("renders today's body when Custom metadata is %s", (_, customMetadata) => {
    expect(formatIssueBody({ ...feedback, customMetadata })).toBe(todaysOutput);
  });

  it("drops the page line when the Feedback has no page URL", () => {
    expect(formatIssueBody({ ...feedback, pageUrl: null })).toBe(
      todaysOutput.replace(
        "**Page:** [example.com/settings](https://example.com/settings)\n",
        "",
      ),
    );
  });
});

describe("formatIssueBody for a video Feedback", () => {
  const videoFeedback: Parameters<typeof formatIssueBody>[0] = {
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

  const videoBody = (videoLine: string) =>
    [
      "> The logo jumps when the menu opens",
      "",
      `**Video:** ${videoLine}`,
      "",
      "![Screenshot](https://cdn.example.com/frame.jpg?X-Amz-Expires=3600)",
      "",
      "**Reported by:** Curious Otter",
      "",
      "**Environment:** Chrome 130 · macOS",
      "",
      '<sub><a href="https://faster-fixes.com">Faster Fixes</a> · <a href="https://app.example.com/videos/vid_1?feedbackId=fb_1">View in dashboard</a></sub>',
    ].join("\n");

  it("renders the Video line with the instant and the point, and no page sections", () => {
    expect(formatIssueBody(videoFeedback)).toBe(
      videoBody("Homepage walkthrough v1 · At 0:12.340 · Point at 42%, 61%"),
    );
  });

  it("renders a range with an area", () => {
    expect(
      formatIssueBody({
        ...videoFeedback,
        startMs: 41000,
        endMs: 47500,
        frameX: 0.1,
        frameY: 0.2,
        frameWidth: 0.45,
        frameHeight: 0.5,
      }),
    ).toBe(
      videoBody(
        "Homepage walkthrough v1 · From 0:41.000 to 0:47.500 · Area from (10%, 20%) to (55%, 70%)",
      ),
    );
  });

  it("renders time only when the Reviewer marked no part of the frame", () => {
    expect(
      formatIssueBody({ ...videoFeedback, frameX: null, frameY: null }),
    ).toBe(videoBody("Homepage walkthrough v1 · At 0:12.340"));
  });

  it("drops the Screenshot and Environment when neither was captured", () => {
    const body = formatIssueBody({
      ...videoFeedback,
      screenshotUrl: null,
      browserName: null,
      browserVersion: null,
      os: null,
    });

    expect(body).not.toContain("Screenshot");
    expect(body).not.toContain("Environment");
    expect(body).toContain("**Reported by:** Curious Otter");
  });

  it("writes no Element, Custom metadata, Diagnostics or Share link", () => {
    const body = formatIssueBody(videoFeedback);

    expect(body).not.toContain("**Element:**");
    expect(body).not.toContain("Custom metadata");
    expect(body).not.toContain("Diagnostics");
    expect(body).not.toContain("/review/");
    expect(body).not.toContain("/inbox");
  });
});

describe("formatIssueBody with a Recording", () => {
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
  const withTrail: Parameters<typeof formatIssueBody>[0] = {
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
  const playerUrl = "https://app.example.com/inbox?feedbackId=fb_1&player=true";
  const recording = {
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

  it("puts the Recording line before the Screenshot and the Timeline in place of Diagnostics", () => {
    expect(formatIssueBody({ ...withTrail, recording })).toBe(
      [
        "> The save button does nothing",
        "",
        "**Page:** [example.com/settings](https://example.com/settings)",
        "**Element:** `#save`",
        `**Recording:** [Play in Faster Fixes](${playerUrl}) · 48 s`,
        "",
        "![Screenshot](https://cdn.example.com/shot.png)",
        "",
        "<details>",
        "<summary>Environment</summary>",
        "",
        "Chrome 130 · macOS · 1280 × 720",
        "Submitted by Ada",
        "",
        "</details>",
        "",
        "<details>",
        "<summary>Timeline (2 steps, 1 console, 1 network)</summary>",
        "",
        '- -12.4 s  click button "Save changes" (form.settings > button.primary)',
        "- -12.0 s  `POST` https://example.com/api/settings → 500 (120ms)",
        "- -11.0 s  `error` Save failed",
        '- 0.0 s  selection button "Save changes" (#save), the element the comment is about',
        "",
        "</details>",
        "",
        '<sub><a href="https://faster-fixes.com">Faster Fixes</a> · <a href="https://app.example.com/inbox?feedback=fb_1">View in dashboard</a></sub>',
      ].join("\n"),
    );
  });

  it("renders today's body when the Feedback has no Recording", () => {
    expect(formatIssueBody({ ...feedback, recording: null })).toBe(
      todaysOutput,
    );
  });

  it("prints a sub-second Recording as 1 s", () => {
    expect(
      formatIssueBody({
        ...feedback,
        recording: { ...recording, durationMs: 300 },
      }),
    ).toContain(`**Recording:** [Play in Faster Fixes](${playerUrl}) · 1 s`);
  });

  it("keeps the line and Diagnostics as today when the Recording cannot be read", () => {
    expect(
      formatIssueBody({
        ...feedback,
        recording: {
          form: "automatic",
          playerUrl,
          durationMs: 48_300,
          startedAt: null,
          timeline: null,
        },
      }),
    ).toBe(
      todaysOutput.replace(
        "**Element:** `#save`\n",
        `**Element:** \`#save\`\n**Recording:** [Play in Faster Fixes](${playerUrl}) · 48 s\n`,
      ),
    );
  });

  it("leaves out plain messages before errors when the Timeline is too long", () => {
    const message = "x".repeat(2_000);
    const timeline = toIssueTimeline(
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

    const body = formatIssueBody({
      ...feedback,
      recording: { ...recording, timeline },
    });

    expect(body.length).toBeLessThan(65_536);
    expect(body).toContain(
      "<summary>Timeline (2 steps, 24 console, 0 network)</summary>\n\n16 entries left out. The full log is in Faster Fixes.\n",
    );
    expect(body.match(/`error`/g)).toHaveLength(4);
    expect(body).toContain('click button "Save changes"');
    expect(body).toContain(", the element the comment is about");
  });

  it("gives up the oldest errors last, once every plain message is out", () => {
    const message = "x".repeat(2_000);
    const timeline = toIssueTimeline(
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

    const body = formatIssueBody({
      ...feedback,
      recording: { ...recording, timeline },
    });

    expect(body).toContain("7 entries left out.");
    expect(body).not.toContain("api/ok");
    expect(body).not.toContain("`warn` 5 x");
    expect(body).toContain("`warn` 6 x");
    expect(body).toContain('click button "Save changes"');
  });

  it("says what the Widget left out after what the cut left out", () => {
    const message = "x".repeat(2_000);
    const diagnosticTrail = {
      console: Array.from({ length: 40 }, (_, index) => ({
        level: "log" as const,
        message,
        timestamp: SELECTION_AT - 40_000 + index * 1_000,
      })),
      network: [],
      leftOut: { console: 30, network: 12 },
    };

    const body = formatIssueBody({
      ...feedback,
      diagnosticTrail,
      recording: {
        ...recording,
        timeline: toIssueTimeline(
          mergeRecordingTimeline({ steps, diagnosticTrail }),
        ),
      },
    });

    expect(body).toContain(
      "16 entries left out. The full log is in Faster Fixes. The Widget left out 30 console and 12 network entries.\n",
    );
  });

  it("counts a single step in the singular", () => {
    expect(
      formatIssueBody({
        ...feedback,
        recording: {
          ...recording,
          timeline: toIssueTimeline(
            mergeRecordingTimeline({
              steps: steps.slice(1),
              diagnosticTrail: null,
            }),
          ),
        },
      }),
    ).toContain("<summary>Timeline (1 step, 0 console, 0 network)</summary>");
  });

  it("renders a video Feedback exactly as today", () => {
    const videoFeedback = { ...feedback, videoId: "vid_1", videoTitle: "Demo" };

    expect(formatIssueBody({ ...videoFeedback, recording })).toBe(
      formatIssueBody(videoFeedback),
    );
  });
});

describe("formatIssueBody with a narrated Recording", () => {
  const STARTED_AT = 1_794_400_000_000;
  const ENDED_AT = STARTED_AT + 108_000;
  const steps = [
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
  const diagnosticTrail = {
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
      {
        method: "GET",
        url: "https://example.com/api/late",
        status: 0,
        duration: 0,
        timestamp: ENDED_AT + 12_000,
      },
    ],
  };
  const playerUrl = "https://app.example.com/inbox?feedbackId=fb_1&player=true";
  const timeline = toIssueTimeline(
    mergeRecordingTimeline({
      form: "narrated",
      steps,
      diagnosticTrail,
      endedAt: ENDED_AT,
    }),
  );
  const narrated: Parameters<typeof formatIssueBody>[0] = {
    ...feedback,
    description: "",
    selector: null,
    diagnosticTrail,
    recording: {
      form: "narrated",
      playerUrl,
      durationMs: 108_000,
      startedAt: STARTED_AT,
      timeline,
    },
  };

  it("has the narrated line, no Element line and a short Timeline from the start", () => {
    expect(formatIssueBody(narrated)).toBe(
      [
        "**Page:** [example.com/settings](https://example.com/settings)",
        `**Narrated recording:** [Play in Faster Fixes](${playerUrl}) · 1 min 48 s`,
        "",
        "<details>",
        "<summary>Environment</summary>",
        "",
        "Chrome 130 · macOS · 1280 × 720",
        "Submitted by Ada",
        "",
        "</details>",
        "",
        "<details>",
        "<summary>Timeline (2 steps, 2 console, 2 network)</summary>",
        "",
        "- -2.0 s  `warn` Deprecated prop",
        "- 0.0 s  Page load",
        '- 5.0 s  click button "Save changes" (form.settings > button.primary)',
        "- 6.0 s  `error` Save failed (×3)",
        "- 6.5 s  `POST` https://example.com/api/settings → 500 (120ms)",
        "- 120.0 s  `GET` https://example.com/api/late → ERR (0ms)",
        "",
        "Steps, errors, warnings and failed requests. The full log is in Faster Fixes.",
        "",
        "</details>",
        "",
        '<sub><a href="https://faster-fixes.com">Faster Fixes</a> · <a href="https://app.example.com/inbox?feedback=fb_1">View in dashboard</a></sub>',
      ].join("\n"),
    );
  });

  it("quotes the note when there is one", () => {
    expect(
      formatIssueBody({ ...narrated, description: "Saving fails" }).startsWith(
        "> Saving fails\n\n**Page:**",
      ),
    ).toBe(true);
  });

  it("prints no Element line even when the Feedback has a selector", () => {
    const body = formatIssueBody({ ...narrated, selector: "#save" });

    expect(body).not.toContain("**Element:**");
    expect(body).not.toContain("**Area:**");
  });

  it("lists no sentence, successful request or plain message, even when handed some", () => {
    const withSentence = {
      ...timeline,
      entries: [
        ...timeline.entries,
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
    } as unknown as IssueTimeline;

    const body = formatIssueBody({
      ...narrated,
      recording: { ...narrated.recording!, timeline: withSentence },
    });

    expect(body).not.toContain("said");
    expect(body).not.toContain("The save button does nothing");
    expect(body).not.toContain("api/ok");
    expect(body).not.toContain("rendered");
  });

  it("gives up errors oldest first over budget, keeps the steps and says how many", () => {
    const message = "x".repeat(2_000);
    const busyTrail = {
      console: Array.from({ length: 40 }, (_, index) => ({
        level: "error" as const,
        message: `${index} ${message}`,
        timestamp: STARTED_AT + index * 1_000,
      })),
      network: [],
    };
    const body = formatIssueBody({
      ...narrated,
      diagnosticTrail: busyTrail,
      recording: {
        ...narrated.recording!,
        timeline: toIssueTimeline(
          mergeRecordingTimeline({
            form: "narrated",
            steps,
            diagnosticTrail: busyTrail,
            endedAt: ENDED_AT,
          }),
        ),
      },
    });

    expect(body.length).toBeLessThan(65_536);
    expect(body).toContain(
      "<summary>Timeline (2 steps, 24 console, 0 network)</summary>\n\n16 entries left out. The full log is in Faster Fixes.\n",
    );
    expect(body).not.toContain("`error` 15 x");
    expect(body).toContain("`error` 16 x");
    expect(body).toContain("Page load");
    expect(body).toContain('click button "Save changes"');
  });

  it("prints no Timeline when a readable Recording has nothing to list", () => {
    const body = formatIssueBody({
      ...narrated,
      recording: {
        ...narrated.recording!,
        timeline: { entries: [], droppedCount: 0, afterSelectionCount: 0 },
      },
    });

    expect(body).not.toContain("<summary>Timeline");
    expect(body).not.toContain("Diagnostics");
  });

  const shortDiagnostics = [
    "<details>",
    "<summary>Diagnostics (2 console, 2 network)</summary>",
    "",
    "**Console**",
    "",
    "- `warn` Deprecated prop",
    "- `error` Save failed (×3)",
    "",
    "**Network**",
    "",
    "- `POST` https://example.com/api/settings → 500 (120ms)",
    "- `GET` https://example.com/api/late → ERR (0ms)",
    "",
    "Errors, warnings and failed requests. The full log is in Faster Fixes.",
    "",
    "</details>",
  ].join("\n");

  it("keeps the Recording line and a short Diagnostics block when the file cannot be read", () => {
    const body = formatIssueBody({
      ...narrated,
      recording: { ...narrated.recording!, startedAt: null, timeline: null },
    });

    expect(body).toContain(
      `**Narrated recording:** [Play in Faster Fixes](${playerUrl}) · 1 min 48 s`,
    );
    expect(body).toContain(shortDiagnostics);
    expect(body).not.toContain("api/ok");
    expect(body).not.toContain("rendered");
  });

  it("drops the Recording line and keeps a short Diagnostics block once the Recording was removed", () => {
    const body = formatIssueBody({
      ...narrated,
      recording: null,
      narratedRecordingRemoved: true,
    });

    expect(body).not.toContain("recording:**");
    expect(body).toContain(shortDiagnostics);
    expect(body).not.toContain("api/ok");
    expect(body).not.toContain("rendered");
  });

  it("cuts the short Diagnostics block by class under the budget and says how many", () => {
    const message = "x".repeat(2_000);
    const busyTrail = {
      console: [
        ...Array.from({ length: 40 }, (_, index) => ({
          level: "error" as const,
          message: `${index} ${message}`,
          timestamp: STARTED_AT + index * 1_000,
        })),
        { level: "log" as const, message: "rendered", timestamp: STARTED_AT },
      ],
      network: [],
      leftOut: { console: 30, network: 12 },
    };
    const body = formatIssueBody({
      ...narrated,
      diagnosticTrail: busyTrail,
      recording: null,
      narratedRecordingRemoved: true,
    });

    expect(body.length).toBeLessThan(65_536);
    expect(body).toContain(
      "<summary>Diagnostics (24 console, 0 network)</summary>\n\n16 entries left out. The full log is in Faster Fixes. The Widget left out 30 console and 12 network entries.\n",
    );
    expect(body).not.toContain("`error` 15 x");
    expect(body).toContain("`error` 16 x");
    expect(body).not.toContain("rendered");
  });

  it("prints no Diagnostics when the Trail of a removed Recording has nothing to list", () => {
    const body = formatIssueBody({
      ...narrated,
      diagnosticTrail: {
        console: [{ level: "log", message: "rendered", timestamp: 0 }],
        network: [],
      },
      recording: null,
      narratedRecordingRemoved: true,
    });

    expect(body).not.toContain("Diagnostics");
  });

  it("keeps today's Diagnostics for a Feedback that is not narrated", () => {
    const body = formatIssueBody({
      ...narrated,
      recording: null,
      narratedRecordingRemoved: false,
    });

    expect(body).toContain(
      "<summary>Diagnostics (3 console, 3 network)</summary>",
    );
    expect(body).toContain("api/ok");
    expect(body).toContain("rendered");
    expect(body).not.toContain("Errors, warnings and failed requests.");
  });
});

describe("formatIssueBody for an area Selection", () => {
  const container = {
    reactComponentPath: "App > Hero",
    sourceFile: "src/hero.tsx:12",
    elementDescription: "section.hero",
  };
  const areaFeedback = {
    ...feedback,
    selector: "#hero",
    metadata: {
      ...container,
      selection: {
        viewport: { width: 1280, height: 720 },
        area: { left: 40.4, top: 120, width: 320, height: 180.6 },
      },
    },
  };

  it("renders an Area line, then the container on an Inside line, with no click point", () => {
    expect(formatIssueBody(areaFeedback)).toBe(
      todaysOutput.replace(
        "**Element:** `#save`",
        [
          "**Area:** 320 × 181 at (40, 120) in a 1280 × 720 viewport",
          "**Inside:** `App > Hero` · `src/hero.tsx:12` · `#hero`",
        ].join("\n"),
      ),
    );
  });

  it("drops the Inside line when nothing is known about the container", () => {
    const body = formatIssueBody({
      ...areaFeedback,
      selector: null,
      metadata: { selection: areaFeedback.metadata.selection },
    });

    expect(body).toContain(
      "**Area:** 320 × 181 at (40, 120) in a 1280 × 720 viewport",
    );
    expect(body).not.toContain("**Inside:**");
    expect(body).not.toContain("**Element:**");
  });

  it("renders an element Selection with its click point as today", () => {
    expect(
      formatIssueBody({
        ...feedback,
        clickX: 12,
        clickY: 34,
        metadata: {
          ...container,
          selection: {
            viewport: { width: 1280, height: 720 },
            element: { left: 0, top: 0, width: 80, height: 32 },
            click: { x: 12, y: 34 },
          },
        },
      }),
    ).toBe(
      todaysOutput.replace(
        "**Element:** `#save`",
        "**Element:** `App > Hero` · `src/hero.tsx:12` · `#save` · at (12, 34)",
      ),
    );
  });
});
