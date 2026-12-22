// Atlassian Document Format body for a mirrored Feedback. Mirrors the sections of
// the Markdown formatter of the integration domain (github/format-issue-body),
// but ADF is a structured JSON tree — Jira's v3 API rejects Markdown — so the
// two cannot share a renderer. Keep the section order in sync when either side changes.

import {
  describeSelectionArea,
  type FeedbackTitleSource,
  fitTimeline,
  formatConsoleRepeat,
  formatNarratedRecordingDuration,
  formatTimelineNotes,
  formatTimelineStep,
  formatTimelineTime,
  getFeedbackTitle,
  readPageSelection,
  type TimelineClock,
} from "@/app/_domains/feedback";
import {
  describeDiagnostics,
  describeTimeline,
  describeVideoLocation,
  formatIssueTitle,
  formatRecordingDuration,
  hasNote,
  type IssueRecording,
  type IssueTimeline,
  type IssueTimelineEntry,
  isNarratedFeedback,
  issueTimelineLeftOut,
  keptDiagnosticTrail,
  prepareIssueShortDiagnostics,
  prepareIssueTimeline,
} from "../github/format-issue-body";
import type { CustomMetadata, DiagnosticTrail } from "@fasterfixes/core";

// Jira's limit on a description, counted here on the serialized document,
// which is never shorter than the text Jira may count instead.
const JIRA_DESCRIPTION_MAX_CHARACTERS = 32_767;

type AdfMark =
  | { type: "strong" }
  | { type: "code" }
  | { type: "em" }
  | { type: "link"; attrs: { href: string } };

type AdfText = { type: "text"; text: string; marks?: AdfMark[] };

type AdfNode =
  | AdfText
  | { type: "paragraph"; content?: AdfNode[] }
  | { type: "blockquote"; content: AdfNode[] }
  | { type: "bulletList"; content: AdfNode[] }
  | { type: "listItem"; content: AdfNode[] }
  | { type: "expand"; attrs: { title: string }; content: AdfNode[] };

export type AdfDocument = {
  version: 1;
  type: "doc";
  content: AdfNode[];
};

export type FeedbackForJiraIssue = {
  // The written note, empty when there is none.
  description: string;
  pageUrl: string | null;
  selector: string | null;
  clickX: number | null;
  clickY: number | null;
  browserName: string | null;
  browserVersion: string | null;
  os: string | null;
  viewportWidth: number | null;
  viewportHeight: number | null;
  screenshotUrl: string | null;
  reviewerName: string;
  metadata: Record<string, unknown> | null;
  diagnosticTrail: DiagnosticTrail | null;
  customMetadata?: CustomMetadata | null;
  dashboardUrl: string;
  // Optional: absent or null when the Feedback has no Recording.
  recording?: IssueRecording | null;
  // The team removed the narrated Recording: `recording` is then null.
  narratedRecordingRemoved?: boolean;
  // Optional: absent or null on a page Feedback (ADR-0020).
  videoId?: string | null;
  videoTitle?: string | null;
  startMs?: number | null;
  endMs?: number | null;
  frameX?: number | null;
  frameY?: number | null;
  frameWidth?: number | null;
  frameHeight?: number | null;
};

const SEPARATOR = " · ";

function text(value: string, marks?: AdfMark[]): AdfText {
  return { type: "text", text: value, ...(marks ? { marks } : {}) };
}

function link(label: string, href: string): AdfText {
  return text(label, [{ type: "link", attrs: { href } }]);
}

// Jira rejects a text node with an empty string, so a blank line becomes an
// empty paragraph rather than a paragraph wrapping "".
function paragraph(content: AdfNode[]): AdfNode {
  return content.length > 0
    ? { type: "paragraph", content }
    : { type: "paragraph" };
}

function bullet(content: AdfNode[]): AdfNode {
  return { type: "listItem", content: [paragraph(content)] };
}

/**
 * Jira rejects a summary containing newline characters outright (400), unlike
 * GitHub and Linear which accept them — so the description is flattened to one line
 * before the shared 80-char truncation. Truncating first would not help: a
 * newline can sit anywhere inside the first 80 characters.
 */
export function formatJiraSummary(feedback: FeedbackTitleSource): string {
  return formatIssueTitle({
    description: getFeedbackTitle(feedback).replace(/\s+/g, " ").trim(),
  });
}

export function formatIssueAdf(feedback: FeedbackForJiraIssue): AdfDocument {
  if (feedback.videoId) return formatVideoIssueAdf(feedback);

  // Only a note is quoted: a first sentence or a label is a title (ADR-0028).
  const content: AdfNode[] = hasNote(feedback.description)
    ? [quoteDescription(feedback.description)]
    : [];

  if (feedback.pageUrl) {
    const displayUrl = feedback.pageUrl.replace(/^https?:\/\//, "");
    content.push(
      paragraph([
        text("Page: ", [{ type: "strong" }]),
        link(displayUrl, feedback.pageUrl),
      ]),
    );
  }

  // A narrated Recording has no Selection to point at.
  if (feedback.recording?.form !== "narrated") {
    content.push(...selectionParagraphs(feedback));
  }

  if (feedback.recording) {
    content.push(recordingParagraph(feedback.recording));
  }

  if (feedback.screenshotUrl) {
    content.push(screenshotParagraph(feedback.screenshotUrl));
  }

  const environment = buildEnvironmentExpand(feedback);
  if (environment) content.push(environment);

  const customMetadata = buildCustomMetadataExpand(feedback.customMetadata);
  if (customMetadata) content.push(customMetadata);

  content.push(dashboardFooter(feedback.dashboardUrl));

  // The Timeline already holds the Diagnostic Trail's entries, on one clock
  // with the Reviewer's steps; Diagnostics stays when there is no readable
  // Recording. Inserted last so its budget is what the rest leaves.
  const tail = timelineOrDiagnosticsExpand(feedback, content);
  if (tail) content.splice(content.length - 1, 0, tail);

  return { version: 1, type: "doc", content };
}

// Same section order as the Markdown video variant: no page, element, Custom
// metadata or Diagnostics, and the captured frame is the Screenshot.
function formatVideoIssueAdf(feedback: FeedbackForJiraIssue): AdfDocument {
  const content: AdfNode[] = [
    quoteDescription(feedback.description),
    paragraph([
      text("Video: ", [{ type: "strong" }]),
      text(describeVideoLocation(feedback).join(SEPARATOR)),
    ]),
  ];

  if (feedback.screenshotUrl) {
    content.push(screenshotParagraph(feedback.screenshotUrl));
  }

  content.push(
    paragraph([
      text("Reported by: ", [{ type: "strong" }]),
      text(feedback.reviewerName),
    ]),
  );

  const envParts = environmentParts(feedback);
  if (envParts.length > 0) {
    content.push(
      paragraph([
        text("Environment: ", [{ type: "strong" }]),
        text(envParts.join(SEPARATOR)),
      ]),
    );
  }

  content.push(dashboardFooter(feedback.dashboardUrl));

  return { version: 1, type: "doc", content };
}

// The reviewer's words lead, quoted, so they read as a citation rather than as
// Faster Fixes speaking.
function quoteDescription(description: string): AdfNode {
  return {
    type: "blockquote",
    content: description
      .split("\n")
      .map((line) => paragraph(line.length > 0 ? [text(line)] : [])),
  };
}

// ADF cannot hotlink an external image: `mediaSingle` only references files
// already uploaded to Jira's media store, so the screenshot ships as a link.
function screenshotParagraph(screenshotUrl: string): AdfNode {
  return paragraph([
    text("Screenshot: ", [{ type: "strong" }]),
    link("view", screenshotUrl),
  ]);
}

function recordingParagraph({
  form,
  playerUrl,
  durationMs,
}: IssueRecording): AdfNode {
  const narrated = form === "narrated";
  return paragraph([
    text(narrated ? "Narrated recording: " : "Recording: ", [
      { type: "strong" },
    ]),
    link("Play in Faster Fixes", playerUrl),
    text(
      `${SEPARATOR}${narrated ? formatNarratedRecordingDuration(durationMs) : formatRecordingDuration(durationMs)}`,
    ),
  ]);
}

function dashboardFooter(dashboardUrl: string): AdfNode {
  return paragraph([
    link("Faster Fixes", "https://faster-fixes.com"),
    text(SEPARATOR, [{ type: "em" }]),
    link("View in dashboard", dashboardUrl),
  ]);
}

// An area names its container as "Inside", never as the selected element, and
// has no click point (ADR-0026).
function selectionParagraphs(feedback: FeedbackForJiraIssue): AdfNode[] {
  const selection = readPageSelection(feedback);
  if (selection.form === "area") {
    const insideNodes = codeNodes(selection.inside);
    return [
      paragraph([
        text("Area: ", [{ type: "strong" }]),
        text(describeSelectionArea(selection)),
      ]),
      ...(insideNodes.length > 0
        ? [paragraph([text("Inside: ", [{ type: "strong" }]), ...insideNodes])]
        : []),
    ];
  }

  const nodes = codeNodes(selection.element);
  if (feedback.clickX != null && feedback.clickY != null) {
    if (nodes.length > 0) nodes.push(text(SEPARATOR));
    nodes.push(text(`at (${feedback.clickX}, ${feedback.clickY})`));
  }
  return nodes.length > 0
    ? [paragraph([text("Element: ", [{ type: "strong" }]), ...nodes])]
    : [];
}

function codeNodes({
  componentPath,
  sourceFile,
  selector,
}: {
  componentPath: string | null;
  sourceFile: string | null;
  selector: string | null;
}): AdfNode[] {
  const nodes: AdfNode[] = [];
  [componentPath, sourceFile, selector]
    .filter((part): part is string => !!part)
    .forEach((part, index) => {
      if (index > 0) nodes.push(text(SEPARATOR));
      nodes.push(text(part, [{ type: "code" }]));
    });
  return nodes;
}

function environmentParts(feedback: FeedbackForJiraIssue): string[] {
  const parts: string[] = [];

  if (feedback.browserName) {
    parts.push(
      feedback.browserName +
        (feedback.browserVersion ? ` ${feedback.browserVersion}` : ""),
    );
  }
  if (feedback.os) parts.push(feedback.os);
  if (feedback.viewportWidth && feedback.viewportHeight) {
    parts.push(`${feedback.viewportWidth} × ${feedback.viewportHeight}`);
  }
  return parts;
}

function buildEnvironmentExpand(
  feedback: FeedbackForJiraIssue,
): AdfNode | null {
  const parts = environmentParts(feedback);

  if (parts.length === 0 && !feedback.reviewerName) return null;

  const body: AdfNode[] = [];
  if (parts.length > 0) body.push(paragraph([text(parts.join(SEPARATOR))]));
  body.push(paragraph([text(`Submitted by ${feedback.reviewerName}`)]));

  return { type: "expand", attrs: { title: "Environment" }, content: body };
}

function buildCustomMetadataExpand(
  customMetadata: CustomMetadata | null | undefined,
): AdfNode | null {
  const entries = Object.entries(customMetadata ?? {});
  if (entries.length === 0) return null;

  return {
    type: "expand",
    attrs: { title: "Custom metadata" },
    content: [
      {
        type: "bulletList",
        content: entries.map(([key, value]) =>
          bullet([text(`${key}: ${collapseWhitespace(String(value))}`)]),
        ),
      },
    ],
  };
}

function buildDiagnosticsExpand(trail: DiagnosticTrail | null): AdfNode | null {
  const consoleEntries = trail?.console ?? [];
  const networkEntries = trail?.network ?? [];
  if (consoleEntries.length === 0 && networkEntries.length === 0) return null;

  return {
    type: "expand",
    attrs: {
      title: describeDiagnostics(consoleEntries.length, networkEntries.length),
    },
    content: diagnosticsListNodes(consoleEntries, networkEntries, {
      repeats: false,
    }),
  };
}

// `repeats` shows a console entry's count; the automatic Diagnostics keeps
// today's lines.
function diagnosticsListNodes(
  consoleEntries: DiagnosticTrail["console"],
  networkEntries: DiagnosticTrail["network"],
  { repeats }: { repeats: boolean },
): AdfNode[] {
  const body: AdfNode[] = [];

  if (consoleEntries.length > 0) {
    body.push(paragraph([text("Console", [{ type: "strong" }])]));
    body.push({
      type: "bulletList",
      content: consoleEntries.map((entry) =>
        bullet([
          text(entry.level, [{ type: "code" }]),
          text(
            ` ${collapseWhitespace(entry.message)}${repeats ? formatConsoleRepeat(entry.count) : ""}`,
          ),
        ]),
      ),
    });
  }

  if (networkEntries.length > 0) {
    body.push(paragraph([text("Network", [{ type: "strong" }])]));
    body.push({
      type: "bulletList",
      content: networkEntries.map((entry) =>
        bullet([
          text(entry.method, [{ type: "code" }]),
          text(
            ` ${entry.url} → ${entry.status === 0 ? "ERR" : entry.status} (${Math.round(entry.duration)}ms)`,
          ),
        ]),
      ),
    });
  }

  return body;
}

// The short Diagnostics of a narrated Feedback whose Recording gives no
// Timeline: what the cut kept of the Trail, with the same notes and scope
// line as the short Timeline.
function buildShortDiagnosticsExpand(
  timeline: IssueTimeline,
  {
    scopeLine,
    diagnosticTrail,
  }: { scopeLine: string; diagnosticTrail: DiagnosticTrail | null },
): AdfNode {
  const kept = keptDiagnosticTrail(timeline);
  return {
    type: "expand",
    attrs: {
      title: describeDiagnostics(kept.console.length, kept.network.length),
    },
    content: [
      ...formatTimelineNotes(
        timeline,
        issueTimelineLeftOut(diagnosticTrail),
      ).map((note) => paragraph([text(note)])),
      ...diagnosticsListNodes(kept.console, kept.network, { repeats: true }),
      paragraph([text(scopeLine)]),
    ],
  };
}

type TimelineExpandInput = {
  clock: TimelineClock | undefined;
  scopeLine: string | null;
  diagnosticTrail: DiagnosticTrail | null;
};

function buildTimelineExpand(
  timeline: IssueTimeline,
  { clock, scopeLine, diagnosticTrail }: TimelineExpandInput,
): AdfNode {
  return {
    type: "expand",
    attrs: { title: describeTimeline(timeline) },
    content: [
      ...formatTimelineNotes(
        timeline,
        issueTimelineLeftOut(diagnosticTrail),
      ).map((note) => paragraph([text(note)])),
      {
        type: "bulletList",
        content: timeline.entries.map((entry) =>
          bullet([
            text(`${formatTimelineTime(entry, clock)}  `),
            ...timelineEntryNodes(entry),
          ]),
        ),
      },
      ...(scopeLine ? [paragraph([text(scopeLine)])] : []),
    ],
  };
}

function timelineEntryNodes(entry: IssueTimelineEntry): AdfText[] {
  if (entry.kind === "console") {
    return [
      text(entry.entry.level, [{ type: "code" }]),
      text(
        ` ${collapseWhitespace(entry.entry.message)}${formatConsoleRepeat(entry.entry.count)}`,
      ),
    ];
  }
  if (entry.kind === "network") {
    const { method, url, status, duration } = entry.entry;
    return [
      text(method, [{ type: "code" }]),
      text(
        ` ${url} → ${status === 0 ? "ERR" : status} (${Math.round(duration)}ms)`,
      ),
    ];
  }
  return [text(formatTimelineStep(entry.step))];
}

// The Timeline already holds the Diagnostic Trail's entries, on one clock with
// the Reviewer's steps; Diagnostics stays when there is no readable Recording.
// A narrated Feedback never prints its whole Trail: its block is short. Either
// block gives up entries by class order, the steps always kept, until the
// whole description fits Jira's limit.
function timelineOrDiagnosticsExpand(
  feedback: FeedbackForJiraIssue,
  rest: AdfNode[],
): AdfNode | null {
  const budget =
    JIRA_DESCRIPTION_MAX_CHARACTERS -
    JSON.stringify({ version: 1, type: "doc", content: rest }).length;
  // +1 for the comma that joins the expand to its neighbours.
  const fit = (
    timeline: IssueTimeline,
    build: (cut: IssueTimeline) => AdfNode,
  ) =>
    build(
      fitTimeline(
        timeline,
        budget,
        (cut) => JSON.stringify(build(cut)).length + 1,
      ),
    );

  const prepared = prepareIssueTimeline(feedback);
  if (prepared) {
    const input = { ...prepared, diagnosticTrail: feedback.diagnosticTrail };
    return fit(prepared.timeline, (cut) => buildTimelineExpand(cut, input));
  }

  const shortDiagnostics = prepareIssueShortDiagnostics(feedback);
  if (shortDiagnostics) {
    const input = {
      scopeLine: shortDiagnostics.scopeLine,
      diagnosticTrail: feedback.diagnosticTrail,
    };
    return fit(shortDiagnostics.timeline, (cut) =>
      buildShortDiagnosticsExpand(cut, input),
    );
  }
  if (isNarratedFeedback(feedback)) return null;
  return buildDiagnosticsExpand(feedback.diagnosticTrail);
}

// Console messages can be multi-line; ADF list items read better as one line.
function collapseWhitespace(value: string): string {
  return value.replace(/\s*\n\s*/g, " ").trim();
}
