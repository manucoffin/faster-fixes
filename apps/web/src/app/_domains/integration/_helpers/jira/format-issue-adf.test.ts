import { mergeRecordingTimeline } from "@/app/_domains/feedback";
import type { DiagnosticTrail } from "@fasterfixes/core";
import { describe, expect, it } from "vitest";
import {
  formatIssueBody,
  type IssueTimeline,
  toIssueTimeline,
} from "../github/format-issue-body";
import {
  type FeedbackForJiraIssue,
  formatIssueAdf,
  formatJiraSummary,
} from "./format-issue-adf";

const feedback: FeedbackForJiraIssue = {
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
  dashboardUrl: "https://app.example.com/inbox?feedback=fb_1",
};

function expandTitles(doc: ReturnType<typeof formatIssueAdf>): string[] {
  return doc.content.flatMap((node) =>
    node.type === "expand" ? [node.attrs.title] : [],
  );
}

describe("formatJiraSummary", () => {
  it("flattens the description to one line", () => {
    expect(formatJiraSummary({ description: "Broken\nsave  button" })).toBe(
      "Broken save button",
    );
  });

  it("names a narrated Recording whose note is empty", () => {
    expect(
      formatJiraSummary({ description: "", recordingDurationMs: 108_000 }),
    ).toBe("Narrated recording, 1 min 48 s");
  });

  it("keeps the note over the first sentence", () => {
    expect(
      formatJiraSummary({
        description: "The save button does nothing",
        recordingDurationMs: 108_000,
        firstSentence: "So I clicked save.",
      }),
    ).toBe("The save button does nothing");
  });

  it("takes the first sentence when the note is empty, with no quotes", () => {
    expect(
      formatJiraSummary({
        description: "",
        recordingDurationMs: 108_000,
        firstSentence: "So I clicked save.",
      }),
    ).toBe("So I clicked save.");
  });

  it("cuts a long first sentence at 80 characters", () => {
    expect(
      formatJiraSummary({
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
      formatJiraSummary({ description: "", recordingDurationMs: null }),
    ).toBe("Narrated recording");
  });
});

describe("formatIssueAdf", () => {
  it("opens on the page line when the note is empty", () => {
    const doc = formatIssueAdf({
      ...feedback,
      description: "",
      selector: null,
    });
    expect(doc.content.some((node) => node.type === "blockquote")).toBe(false);
    expect(JSON.stringify(doc.content[0])).toContain("Page: ");
  });

  it("quotes the note when there is one", () => {
    const doc = formatIssueAdf(feedback);
    expect(doc.content[0]?.type).toBe("blockquote");
  });

  it("renders a Custom metadata expand after Environment with one bullet per pair, in declared order", () => {
    const doc = formatIssueAdf({
      ...feedback,
      customMetadata: { userId: "42", plan: "pro", beta: true, team: null },
    });

    expect(expandTitles(doc)).toEqual([
      "Environment",
      "Custom metadata",
      "Diagnostics (1 console, 0 network)",
    ]);
    expect(
      doc.content.find(
        (node) =>
          node.type === "expand" && node.attrs.title === "Custom metadata",
      ),
    ).toEqual({
      type: "expand",
      attrs: { title: "Custom metadata" },
      content: [
        {
          type: "bulletList",
          content: ["userId: 42", "plan: pro", "beta: true", "team: null"].map(
            (line) => ({
              type: "listItem",
              content: [
                { type: "paragraph", content: [{ type: "text", text: line }] },
              ],
            }),
          ),
        },
      ],
    });
  });

  it.each([
    ["null", null],
    ["empty", {}],
  ])(
    "renders today's document when Custom metadata is %s",
    (_, customMetadata) => {
      expect(formatIssueAdf({ ...feedback, customMetadata })).toEqual(
        formatIssueAdf(feedback),
      );
      expect(expandTitles(formatIssueAdf(feedback))).toEqual([
        "Environment",
        "Diagnostics (1 console, 0 network)",
      ]);
    },
  );

  it("drops the Page paragraph when the Feedback has no page URL", () => {
    const withPage = formatIssueAdf(feedback);
    const withoutPage = formatIssueAdf({ ...feedback, pageUrl: null });

    expect(withoutPage.content).toHaveLength(withPage.content.length - 1);
    expect(JSON.stringify(withoutPage)).not.toContain("Page: ");
    expect(JSON.stringify(withoutPage)).not.toContain("null");
  });
});

describe("formatIssueAdf for a video Feedback", () => {
  const videoFeedback: FeedbackForJiraIssue = {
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

  const labelled = (label: string, value: string) => ({
    type: "paragraph",
    content: [
      { type: "text", text: label, marks: [{ type: "strong" }] },
      { type: "text", text: value },
    ],
  });

  const videoDocument = (videoLine: string) => ({
    version: 1,
    type: "doc",
    content: [
      {
        type: "blockquote",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "The logo jumps when the menu opens" },
            ],
          },
        ],
      },
      labelled("Video: ", videoLine),
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Screenshot: ", marks: [{ type: "strong" }] },
          {
            type: "text",
            text: "view",
            marks: [
              {
                type: "link",
                attrs: {
                  href: "https://cdn.example.com/frame.jpg?X-Amz-Expires=3600",
                },
              },
            ],
          },
        ],
      },
      labelled("Reported by: ", "Curious Otter"),
      labelled("Environment: ", "Chrome 130 · macOS"),
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Faster Fixes",
            marks: [
              { type: "link", attrs: { href: "https://faster-fixes.com" } },
            ],
          },
          { type: "text", text: " · ", marks: [{ type: "em" }] },
          {
            type: "text",
            text: "View in dashboard",
            marks: [
              {
                type: "link",
                attrs: {
                  href: "https://app.example.com/videos/vid_1?feedbackId=fb_1",
                },
              },
            ],
          },
        ],
      },
    ],
  });

  it("renders the Video paragraph with the instant and the point, in order", () => {
    expect(formatIssueAdf(videoFeedback)).toEqual(
      videoDocument(
        "Homepage walkthrough v1 · At 0:12.340 · Point at 42%, 61%",
      ),
    );
  });

  it("renders a range with an area", () => {
    expect(
      formatIssueAdf({
        ...videoFeedback,
        startMs: 41000,
        endMs: 47500,
        frameX: 0.1,
        frameY: 0.2,
        frameWidth: 0.45,
        frameHeight: 0.5,
      }),
    ).toEqual(
      videoDocument(
        "Homepage walkthrough v1 · From 0:41.000 to 0:47.500 · Area from (10%, 20%) to (55%, 70%)",
      ),
    );
  });

  it("renders time only when the Reviewer marked no part of the frame", () => {
    expect(
      formatIssueAdf({ ...videoFeedback, frameX: null, frameY: null }),
    ).toEqual(videoDocument("Homepage walkthrough v1 · At 0:12.340"));
  });

  it("drops the Screenshot and Environment when neither was captured", () => {
    const json = JSON.stringify(
      formatIssueAdf({
        ...videoFeedback,
        screenshotUrl: null,
        browserName: null,
        browserVersion: null,
        os: null,
      }),
    );

    expect(json).not.toContain("Screenshot");
    expect(json).not.toContain("Environment");
    expect(json).toContain("Reported by: ");
  });

  it("writes no expand, Element, Share link or inbox link", () => {
    const doc = formatIssueAdf(videoFeedback);
    const json = JSON.stringify(doc);

    expect(expandTitles(doc)).toEqual([]);
    expect(json).not.toContain("Element: ");
    expect(json).not.toContain("/review/");
    expect(json).not.toContain("/inbox");
  });
});

describe("formatIssueAdf with a Recording", () => {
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
  const withTrail: FeedbackForJiraIssue = {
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

  const recordingParagraph = (duration: string) => ({
    type: "paragraph",
    content: [
      { type: "text", text: "Recording: ", marks: [{ type: "strong" }] },
      {
        type: "text",
        text: "Play in Faster Fixes",
        marks: [{ type: "link", attrs: { href: playerUrl } }],
      },
      { type: "text", text: ` · ${duration}` },
    ],
  });

  const item = (...content: unknown[]) => ({
    type: "listItem",
    content: [{ type: "paragraph", content }],
  });

  // First words of each top-level node, to compare section order.
  const sections = (doc: ReturnType<typeof formatIssueAdf>) =>
    doc.content.map((node) => {
      if (node.type === "expand") return node.attrs.title.split(" ")[0] ?? "";
      if (node.type === "blockquote") return "Comment";
      const first = node.type === "paragraph" ? node.content?.[0] : undefined;
      return first?.type === "text" ? first.text.replace(/: $/, "") : "";
    });

  it("puts the Recording paragraph after Element and the Timeline in place of Diagnostics", () => {
    const doc = formatIssueAdf({ ...withTrail, recording });

    expect(sections(doc)).toEqual([
      "Comment",
      "Page",
      "Element",
      "Recording",
      "Screenshot",
      "Environment",
      "Timeline",
      "Faster Fixes",
    ]);
    expect(doc.content[3]).toEqual(recordingParagraph("48 s"));
    expect(doc.content[6]).toEqual({
      type: "expand",
      attrs: { title: "Timeline (2 steps, 1 console, 1 network)" },
      content: [
        {
          type: "bulletList",
          content: [
            item(
              { type: "text", text: "-12.4 s  " },
              {
                type: "text",
                text: 'click button "Save changes" (form.settings > button.primary)',
              },
            ),
            item(
              { type: "text", text: "-12.0 s  " },
              { type: "text", text: "POST", marks: [{ type: "code" }] },
              {
                type: "text",
                text: " https://example.com/api/settings → 500 (120ms)",
              },
            ),
            item(
              { type: "text", text: "-11.0 s  " },
              { type: "text", text: "error", marks: [{ type: "code" }] },
              { type: "text", text: " Save failed" },
            ),
            item(
              { type: "text", text: "0.0 s  " },
              {
                type: "text",
                text: 'selection button "Save changes" (#save), the element the comment is about',
              },
            ),
          ],
        },
      ],
    });
  });

  it("renders a repeated console entry once with its count", () => {
    const repeatedTrail = {
      console: [
        {
          level: "error" as const,
          message: "Save failed",
          timestamp: SELECTION_AT - 11_000,
          count: 7,
        },
      ],
      network: [],
    };
    const doc = formatIssueAdf({
      ...withTrail,
      diagnosticTrail: repeatedTrail,
      recording: {
        ...recording,
        timeline: toIssueTimeline(
          mergeRecordingTimeline({
            steps,
            diagnosticTrail: repeatedTrail,
          }),
        ),
      },
    });

    expect(JSON.stringify(doc)).toContain('"text":" Save failed (×7)"');
  });

  it("orders its sections as the GitHub body does", () => {
    const githubSections = formatIssueBody({
      ...withTrail,
      id: "fb_1",
      projectId: "prj_1",
      recording,
    })
      .split("\n")
      .flatMap((line) => {
        const label = /^\*\*(\w+):\*\*/.exec(line)?.[1];
        if (label) return [label];
        const summary = /^<summary>(\w+)/.exec(line)?.[1];
        if (summary) return [summary];
        if (line.startsWith("![Screenshot]")) return ["Screenshot"];
        return [];
      });

    expect(
      sections(formatIssueAdf({ ...withTrail, recording })).filter((section) =>
        githubSections.includes(section),
      ),
    ).toEqual(githubSections);
  });

  it("prints a sub-second Recording as 1 s", () => {
    expect(
      formatIssueAdf({
        ...feedback,
        recording: { ...recording, durationMs: 300 },
      }).content,
    ).toContainEqual(recordingParagraph("1 s"));
  });

  it("states the entries left out before the list", () => {
    const doc = formatIssueAdf({
      ...feedback,
      recording: {
        ...recording,
        timeline: { ...recording.timeline, droppedCount: 3 },
      },
    });
    const timeline = doc.content.find(
      (node) =>
        node.type === "expand" && node.attrs.title.startsWith("Timeline"),
    );

    expect(timeline?.type === "expand" && timeline.content[0]).toEqual({
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "3 entries left out. The full log is in Faster Fixes.",
        },
      ],
    });
  });

  it("keeps the paragraph and Diagnostics as today when the Recording cannot be read", () => {
    const today = formatIssueAdf(feedback);
    const doc = formatIssueAdf({
      ...feedback,
      recording: {
        form: "automatic",
        playerUrl,
        durationMs: 48_300,
        startedAt: null,
        timeline: null,
      },
    });

    expect(doc.content).toEqual([
      ...today.content.slice(0, 3),
      recordingParagraph("48 s"),
      ...today.content.slice(3),
    ]);
  });

  it("renders today's document when the Feedback has no Recording", () => {
    expect(formatIssueAdf({ ...feedback, recording: null })).toEqual(
      formatIssueAdf(feedback),
    );
  });

  it("renders a video Feedback exactly as today", () => {
    const videoFeedback = { ...feedback, videoId: "vid_1", videoTitle: "Demo" };

    expect(formatIssueAdf({ ...videoFeedback, recording })).toEqual(
      formatIssueAdf(videoFeedback),
    );
  });

  it("keeps a Timeline of 120 typical entries whole", () => {
    const timeline = toIssueTimeline(
      mergeRecordingTimeline({
        steps: [
          ...Array.from({ length: 59 }, (_, index) => ({
            ...steps[0]!,
            timestamp: SELECTION_AT - 60_000 + index * 1_000,
            offsetMs: -60_000 + index * 1_000,
          })),
          steps[1]!,
        ],
        diagnosticTrail: {
          console: Array.from({ length: 30 }, (_, index) => ({
            level: "error" as const,
            message:
              "TypeError: Cannot read properties of undefined (reading 'id')",
            timestamp: SELECTION_AT - 59_500 + index * 2_000,
          })),
          network: Array.from({ length: 30 }, (_, index) => ({
            method: "GET",
            url: "https://example.com/api/projects/prj_1/settings?include=members",
            status: 200,
            duration: 84,
            timestamp: SELECTION_AT - 58_500 + index * 2_000,
          })),
        },
      }),
    );

    const doc = formatIssueAdf({
      ...feedback,
      recording: { ...recording, timeline },
    });

    expect(JSON.stringify(doc).length).toBeLessThanOrEqual(32_767);
    expect(expandTitles(doc)).toContain(
      "Timeline (60 steps, 30 console, 30 network)",
    );
  });

  it("leaves out plain messages before errors when the description would pass Jira's limit", () => {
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

    const doc = formatIssueAdf({
      ...feedback,
      recording: { ...recording, timeline },
    });
    const json = JSON.stringify(doc);

    expect(json.length).toBeLessThanOrEqual(32_767);
    expect(expandTitles(doc)).toContain(
      "Timeline (2 steps, 14 console, 0 network)",
    );
    expect(json).toContain(
      "26 entries left out. The full log is in Faster Fixes.",
    );
    expect(json.match(/"text":"error"/g)).toHaveLength(4);
    expect(json).toContain(", the element the comment is about");
  });

  it("gives up the oldest errors once every plain message is out, never a step", () => {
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

    const doc = formatIssueAdf({
      ...feedback,
      diagnosticTrail: {
        console: [],
        network: [],
        leftOut: { console: 30, network: 12 },
      },
      recording: { ...recording, timeline },
    });
    const json = JSON.stringify(doc);

    expect(json.length).toBeLessThanOrEqual(32_767);
    expect(json).not.toContain("api/ok");
    expect(json).toMatch(
      /\d+ entries left out\. The full log is in Faster Fixes\. The Widget left out 30 console and 12 network entries\./,
    );
    expect(json).not.toContain(` 0 ${message}`);
    expect(json).toContain(` 29 ${message}`);
    expect(
      expandTitles(doc).find((title) => title.startsWith("Timeline")),
    ).toMatch(/^Timeline \(2 steps, /);
  });
});

describe("formatIssueAdf for an area Selection", () => {
  const container = {
    reactComponentPath: "App > Hero",
    sourceFile: "src/hero.tsx:12",
  };
  const selection = {
    viewport: { width: 1280, height: 720 },
    area: { left: 40, top: 120, width: 320, height: 180 },
  };

  it("replaces the Element paragraph with an Area and an Inside paragraph, with no click point", () => {
    const doc = formatIssueAdf({
      ...feedback,
      selector: "#hero",
      metadata: { ...container, selection },
    });

    expect(doc.content.slice(2, 4)).toEqual([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Area: ", marks: [{ type: "strong" }] },
          {
            type: "text",
            text: "320 × 180 at (40, 120) in a 1280 × 720 viewport",
          },
        ],
      },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Inside: ", marks: [{ type: "strong" }] },
          { type: "text", text: "App > Hero", marks: [{ type: "code" }] },
          { type: "text", text: " · " },
          { type: "text", text: "src/hero.tsx:12", marks: [{ type: "code" }] },
          { type: "text", text: " · " },
          { type: "text", text: "#hero", marks: [{ type: "code" }] },
        ],
      },
    ]);
    expect(JSON.stringify(doc)).not.toContain("Element: ");
  });

  it("drops the Inside paragraph when nothing is known about the container", () => {
    const json = JSON.stringify(
      formatIssueAdf({ ...feedback, selector: null, metadata: { selection } }),
    );

    expect(json).toContain("Area: ");
    expect(json).not.toContain("Inside: ");
  });

  it("renders an element Selection with its click point as today", () => {
    const doc = formatIssueAdf({
      ...feedback,
      clickX: 12,
      clickY: 34,
      metadata: container,
    });

    expect(doc.content[2]).toEqual({
      type: "paragraph",
      content: [
        { type: "text", text: "Element: ", marks: [{ type: "strong" }] },
        { type: "text", text: "App > Hero", marks: [{ type: "code" }] },
        { type: "text", text: " · " },
        { type: "text", text: "src/hero.tsx:12", marks: [{ type: "code" }] },
        { type: "text", text: " · " },
        { type: "text", text: "#save", marks: [{ type: "code" }] },
        { type: "text", text: " · " },
        { type: "text", text: "at (12, 34)" },
      ],
    });
  });
});

describe("formatIssueAdf with a narrated Recording", () => {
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
    ],
  };
  const playerUrl = "https://app.example.com/inbox?feedbackId=fb_1&player=true";
  const narratedTimeline = (trail: DiagnosticTrail) =>
    toIssueTimeline(
      mergeRecordingTimeline({
        form: "narrated",
        steps,
        diagnosticTrail: trail,
        endedAt: ENDED_AT,
      }),
    );
  const narrated: FeedbackForJiraIssue = {
    ...feedback,
    description: "",
    selector: "#save",
    clickX: 10,
    clickY: 20,
    diagnosticTrail,
    recording: {
      form: "narrated",
      playerUrl,
      durationMs: 108_000,
      startedAt: STARTED_AT,
      timeline: narratedTimeline(diagnosticTrail),
    },
  };

  const item = (...content: unknown[]) => ({
    type: "listItem",
    content: [{ type: "paragraph", content }],
  });

  it("has the narrated paragraph, no Element and a short Timeline from the start", () => {
    const doc = formatIssueAdf(narrated);

    expect(doc.content[0]).toEqual({
      type: "paragraph",
      content: [
        { type: "text", text: "Page: ", marks: [{ type: "strong" }] },
        {
          type: "text",
          text: "example.com/settings",
          marks: [
            { type: "link", attrs: { href: "https://example.com/settings" } },
          ],
        },
      ],
    });
    expect(doc.content[1]).toEqual({
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "Narrated recording: ",
          marks: [{ type: "strong" }],
        },
        {
          type: "text",
          text: "Play in Faster Fixes",
          marks: [{ type: "link", attrs: { href: playerUrl } }],
        },
        { type: "text", text: " · 1 min 48 s" },
      ],
    });
    expect(JSON.stringify(doc)).not.toContain("Element");
    expect(doc.content[3]).toEqual({
      type: "expand",
      attrs: { title: "Timeline (2 steps, 2 console, 1 network)" },
      content: [
        {
          type: "bulletList",
          content: [
            item(
              { type: "text", text: "-2.0 s  " },
              { type: "text", text: "warn", marks: [{ type: "code" }] },
              { type: "text", text: " Deprecated prop" },
            ),
            item(
              { type: "text", text: "0.0 s  " },
              { type: "text", text: "Page load" },
            ),
            item(
              { type: "text", text: "5.0 s  " },
              {
                type: "text",
                text: 'click button "Save changes" (form.settings > button.primary)',
              },
            ),
            item(
              { type: "text", text: "6.0 s  " },
              { type: "text", text: "error", marks: [{ type: "code" }] },
              { type: "text", text: " Save failed (×3)" },
            ),
            item(
              { type: "text", text: "6.5 s  " },
              { type: "text", text: "POST", marks: [{ type: "code" }] },
              {
                type: "text",
                text: " https://example.com/api/settings → 500 (120ms)",
              },
            ),
          ],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Steps, errors, warnings and failed requests. The full log is in Faster Fixes.",
            },
          ],
        },
      ],
    });
  });

  it("quotes the note only when there is one", () => {
    expect(formatIssueAdf(narrated).content[0]?.type).toBe("paragraph");
    expect(
      formatIssueAdf({ ...narrated, description: "Saving fails" }).content[0],
    ).toEqual({
      type: "blockquote",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Saving fails" }],
        },
      ],
    });
  });

  it("lists no sentence, successful request or plain message, even when handed some", () => {
    const timeline = narrated.recording!.timeline!;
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

    const json = JSON.stringify(
      formatIssueAdf({
        ...narrated,
        recording: { ...narrated.recording!, timeline: withSentence },
      }),
    );

    expect(json).not.toContain("said");
    expect(json).not.toContain("The save button does nothing");
    expect(json).not.toContain("api/ok");
    expect(json).not.toContain("rendered");
  });

  it("keeps a five-minute Recording on a busy page under Jira's limit, steps whole", () => {
    const message = "x".repeat(2_000);
    const busyTrail = {
      console: Array.from({ length: 300 }, (_, index) => ({
        level: index % 3 === 0 ? ("error" as const) : ("log" as const),
        message: `${index} ${message}`,
        timestamp: STARTED_AT + index * 1_000,
      })),
      network: Array.from({ length: 200 }, (_, index) => ({
        method: "GET",
        url: `https://example.com/api/${index}`,
        status: 200,
        duration: 10,
        timestamp: STARTED_AT + index * 1_500,
      })),
    };

    const doc = formatIssueAdf({
      ...narrated,
      diagnosticTrail: { ...busyTrail, leftOut: { console: 30, network: 12 } },
      recording: {
        ...narrated.recording!,
        durationMs: 300_000,
        timeline: narratedTimeline(busyTrail),
      },
    });
    const json = JSON.stringify(doc);

    expect(json.length).toBeLessThanOrEqual(32_767);
    expect(json).toMatch(
      /\d+ entries left out\. The full log is in Faster Fixes\. The Widget left out 30 console and 12 network entries\./,
    );
    expect(json).not.toContain("api/");
    expect(json).not.toContain(`"text":"log"`);
    expect(json).toContain("Page load");
    expect(json).toContain('click button \\"Save changes\\"');
    expect(json).toContain(` 297 ${message}`);
    expect(
      expandTitles(doc).find((title) => title.startsWith("Timeline")),
    ).toMatch(/^Timeline \(2 steps, \d+ console, 0 network\)$/);
  });

  it("prints no Timeline or Diagnostics when a readable Recording has nothing to list", () => {
    const doc = formatIssueAdf({
      ...narrated,
      recording: {
        ...narrated.recording!,
        timeline: { entries: [], droppedCount: 0, afterSelectionCount: 0 },
      },
    });

    expect(expandTitles(doc)).toEqual(["Environment"]);
  });

  const shortDiagnosticsExpand = {
    type: "expand",
    attrs: { title: "Diagnostics (2 console, 1 network)" },
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Console", marks: [{ type: "strong" }] },
        ],
      },
      {
        type: "bulletList",
        content: [
          item(
            { type: "text", text: "warn", marks: [{ type: "code" }] },
            { type: "text", text: " Deprecated prop" },
          ),
          item(
            { type: "text", text: "error", marks: [{ type: "code" }] },
            { type: "text", text: " Save failed (×3)" },
          ),
        ],
      },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Network", marks: [{ type: "strong" }] },
        ],
      },
      {
        type: "bulletList",
        content: [
          item(
            { type: "text", text: "POST", marks: [{ type: "code" }] },
            {
              type: "text",
              text: " https://example.com/api/settings → 500 (120ms)",
            },
          ),
        ],
      },
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Errors, warnings and failed requests. The full log is in Faster Fixes.",
          },
        ],
      },
    ],
  };

  it("keeps the narrated paragraph and a short Diagnostics when the file cannot be read", () => {
    const doc = formatIssueAdf({
      ...narrated,
      recording: { ...narrated.recording!, startedAt: null, timeline: null },
    });
    const json = JSON.stringify(doc);

    expect(json).toContain("Narrated recording: ");
    expect(doc.content).toContainEqual(shortDiagnosticsExpand);
    expect(json).not.toContain("api/ok");
    expect(json).not.toContain("rendered");
  });

  it("drops the Recording paragraph and keeps a short Diagnostics once the Recording was removed", () => {
    const doc = formatIssueAdf({
      ...narrated,
      recording: null,
      narratedRecordingRemoved: true,
    });
    const json = JSON.stringify(doc);

    expect(json).not.toContain("ecording: ");
    expect(doc.content).toContainEqual(shortDiagnosticsExpand);
  });

  it("keeps a removed Recording's busy Trail under Jira's limit, cut by class", () => {
    const message = "x".repeat(2_000);
    const doc = formatIssueAdf({
      ...narrated,
      diagnosticTrail: {
        console: Array.from({ length: 300 }, (_, index) => ({
          level: index % 3 === 0 ? ("error" as const) : ("log" as const),
          message: `${index} ${message}`,
          timestamp: STARTED_AT + index * 1_000,
        })),
        network: [],
        leftOut: { console: 30, network: 12 },
      },
      recording: null,
      narratedRecordingRemoved: true,
    });
    const json = JSON.stringify(doc);

    expect(json.length).toBeLessThanOrEqual(32_767);
    expect(json).toMatch(
      /\d+ entries left out\. The full log is in Faster Fixes\. The Widget left out 30 console and 12 network entries\./,
    );
    expect(json).not.toContain(`"text":"log"`);
    expect(json).toContain(` 297 ${message}`);
  });

  it("keeps today's Diagnostics for a Feedback that is not narrated", () => {
    const doc = formatIssueAdf({
      ...narrated,
      recording: null,
      narratedRecordingRemoved: false,
    });

    expect(expandTitles(doc)).toContain("Diagnostics (3 console, 2 network)");
    expect(JSON.stringify(doc)).not.toContain(
      "Errors, warnings and failed requests.",
    );
  });

  it("says the same as the GitHub body", () => {
    const body = formatIssueBody({ ...narrated, id: "fb_1", projectId: "p" });
    const json = JSON.stringify(formatIssueAdf(narrated));

    expect(body).toContain("Timeline (2 steps, 2 console, 1 network)");
    expect(json).toContain("Timeline (2 steps, 2 console, 1 network)");
    expect(body).toContain("· 1 min 48 s");
    expect(json).toContain(" · 1 min 48 s");
  });
});
