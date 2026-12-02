import {
  cutTimeline,
  describeSelectionArea,
  type FeedbackTitleSource,
  formatCustomMetadataLines,
  formatDiagnosticTrailLines,
  formatTimelineLines,
  getFeedbackTitle,
  readPageSelection,
  type RecordingTimeline,
  type TimelineLeftOut,
} from "@/app/_domains/feedback";
import {
  describeVideoFeedbackTime,
  describeVideoSelection,
  readVideoSelection,
} from "@/app/_domains/video";
import type { CustomMetadata, DiagnosticTrail } from "@fasterfixes/core";

// GitHub's limit on an Issue body is 65,536 characters; this leaves room for
// the rest of the body. Linear's is higher.
const ISSUE_TIMELINE_MAX_CHARACTERS = 50_000;

const ISSUE_FULL_LOG_SENTENCE = "The full log is in Faster Fixes.";

/** The left-out line of an Issue's Timeline, on every Tracker. */
export function issueTimelineLeftOut(
  diagnosticTrail: DiagnosticTrail | null | undefined,
): TimelineLeftOut {
  return { fullLog: ISSUE_FULL_LOG_SENTENCE, diagnosticTrail };
}

export type IssueRecording = {
  playerUrl: string;
  durationMs: number;
  // `null` when the file cannot be read: Diagnostics is rendered instead.
  timeline: RecordingTimeline | null;
};

export type FeedbackForIssue = {
  id: string;
  comment: string;
  // Names a narrated Recording whose note is empty.
  recordingDurationMs?: number | null;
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
  diagnosticTrail?: DiagnosticTrail | null;
  customMetadata?: CustomMetadata | null;
  projectId: string;
  dashboardUrl: string;
  // Optional: absent or null when the Feedback has no Recording.
  recording?: IssueRecording | null;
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

export function formatIssueTitle(feedback: FeedbackTitleSource): string {
  return truncateTitle(getFeedbackTitle(feedback));
}

function truncateTitle(comment: string): string {
  if (comment.length <= 80) return comment;

  const truncated = comment.slice(0, 80);
  const lastSpace = truncated.lastIndexOf(" ");
  if (lastSpace > 40) {
    return `${truncated.slice(0, lastSpace)}...`;
  }
  return `${truncated}...`;
}

export function formatIssueBody(feedback: FeedbackForIssue): string {
  return [
    formatIssueBodyContent(feedback),
    "",
    dashboardFooter(feedback.dashboardUrl),
  ].join("\n");
}

/**
 * The body without its dashboard footer, for a Tracker that renders its own
 * footer or must fit the content and still keep the dashboard link. The
 * Timeline's lines are cut by class order within `timelineMaxCharacters`.
 */
export function formatIssueBodyContent(
  feedback: FeedbackForIssue,
  timelineMaxCharacters = ISSUE_TIMELINE_MAX_CHARACTERS,
): string {
  if (feedback.videoId) return formatVideoIssueContent(feedback);

  const lines: string[] = [quoteComment(getFeedbackTitle(feedback)), ""];

  // Page URL
  if (feedback.pageUrl) {
    const displayUrl = feedback.pageUrl.replace(/^https?:\/\//, "");
    lines.push(`**Page:** [${displayUrl}](${feedback.pageUrl})`);
  }

  lines.push(...selectionLines(feedback));

  if (feedback.recording) {
    lines.push(formatRecordingLine(feedback.recording));
  }

  // Screenshot
  if (feedback.screenshotUrl) {
    lines.push("");
    lines.push(`![Screenshot](${feedback.screenshotUrl})`);
  }

  // Collapsible environment block
  const envParts = environmentParts(feedback);

  if (envParts.length > 0 || feedback.reviewerName) {
    lines.push("");
    lines.push("<details>");
    lines.push("<summary>Environment</summary>");
    lines.push("");
    if (envParts.length > 0) {
      lines.push(envParts.join(" \u00b7 "));
    }
    lines.push(`Submitted by ${feedback.reviewerName}`);
    lines.push("");
    lines.push("</details>");
  }

  const customMetadataLines = formatCustomMetadataLines(
    feedback.customMetadata,
  );
  if (customMetadataLines.length > 0) {
    lines.push("");
    lines.push("<details>");
    lines.push("<summary>Custom metadata</summary>");
    lines.push("");
    lines.push(...customMetadataLines);
    lines.push("");
    lines.push("</details>");
  }

  lines.push(...diagnosticsOrTimelineLines(feedback, timelineMaxCharacters));

  return lines.join("\n");
}

// The Timeline already holds the Diagnostic Trail's entries, on one clock with
// the Reviewer's steps; Diagnostics stays when there is no readable Recording.
function diagnosticsOrTimelineLines(
  feedback: FeedbackForIssue,
  timelineMaxCharacters: number,
): string[] {
  const timeline = feedback.recording?.timeline;
  if (timeline && timeline.entries.length > 0) {
    const leftOut = issueTimelineLeftOut(feedback.diagnosticTrail);
    const fitted = fitTimeline(
      timeline,
      timelineMaxCharacters,
      (cut) => formatTimelineLines(cut, leftOut).join("\n").length,
    );
    return [
      "",
      "<details>",
      `<summary>${describeTimeline(fitted)}</summary>`,
      "",
      ...formatTimelineLines(fitted, leftOut),
      "",
      "</details>",
    ];
  }

  const lines: string[] = [];
  const diagnosticLines = formatDiagnosticTrailLines(feedback.diagnosticTrail);
  if (diagnosticLines.length > 0) {
    const consoleCount = feedback.diagnosticTrail?.console.length ?? 0;
    const networkCount = feedback.diagnosticTrail?.network.length ?? 0;
    lines.push("");
    lines.push("<details>");
    lines.push(
      `<summary>Diagnostics (${consoleCount} console, ${networkCount} network)</summary>`,
    );
    lines.push("");
    lines.push(...diagnosticLines);
    lines.push("");
    lines.push("</details>");
  }
  return lines;
}

// An area names its container as "Inside", never as the selected element, and
// has no click point (ADR-0026).
function selectionLines(feedback: FeedbackForIssue): string[] {
  const selection = readPageSelection(feedback);
  if (selection.form === "area") {
    const insideParts = codeParts(selection.inside);
    return [
      `**Area:** ${describeSelectionArea(selection)}`,
      ...(insideParts.length > 0
        ? [`**Inside:** ${insideParts.join(" \u00b7 ")}`]
        : []),
    ];
  }

  const locationParts = codeParts(selection.element);
  if (feedback.clickX != null && feedback.clickY != null) {
    locationParts.push(`at (${feedback.clickX}, ${feedback.clickY})`);
  }
  return locationParts.length > 0
    ? [`**Element:** ${locationParts.join(" \u00b7 ")}`]
    : [];
}

function codeParts({
  componentPath,
  sourceFile,
  selector,
}: {
  componentPath: string | null;
  sourceFile: string | null;
  selector: string | null;
}) {
  return [componentPath, sourceFile, selector]
    .filter((part): part is string => !!part)
    .map((part) => `\`${part}\``);
}

function formatRecordingLine({ playerUrl, durationMs }: IssueRecording) {
  return `**Recording:** [Play in Faster Fixes](${playerUrl}) \u00b7 ${formatRecordingDuration(durationMs)}`;
}

export function formatRecordingDuration(durationMs: number) {
  return `${Math.max(1, Math.round(durationMs / 1000))} s`;
}

export function describeTimeline({ entries }: RecordingTimeline) {
  const count = (kind: RecordingTimeline["entries"][number]["kind"]) =>
    entries.filter((entry) => entry.kind === kind).length;
  const steps = count("step");
  return `Timeline (${steps} ${steps === 1 ? "step" : "steps"}, ${count("console")} console, ${count("network")} network)`;
}

/**
 * The length of the Timeline's lines in an Issue body when nothing is cut, `0`
 * when the body has no Timeline: what a Tracker subtracts to learn what the
 * rest of its description leaves for the block.
 */
export function measureIssueTimelineLines(feedback: FeedbackForIssue): number {
  const timeline = feedback.recording?.timeline;
  if (feedback.videoId || !timeline || timeline.entries.length === 0) return 0;
  return formatTimelineLines(
    timeline,
    issueTimelineLeftOut(feedback.diagnosticTrail),
  ).join("\n").length;
}

/**
 * Leaves out entries by class order, the steps always kept, until `measure`
 * of what stays fits `budget`.
 */
export function fitTimeline(
  timeline: RecordingTimeline,
  budget: number,
  measure: (timeline: RecordingTimeline) => number,
): RecordingTimeline {
  const toTimeline = ({
    entries,
    leftOutCount,
  }: {
    entries: RecordingTimeline["entries"];
    leftOutCount: number;
  }) => ({
    ...timeline,
    entries,
    droppedCount: timeline.droppedCount + leftOutCount,
  });
  return toTimeline(
    cutTimeline(timeline.entries, budget, (cut) => measure(toTimeline(cut))),
  );
}

// A video Feedback has no page, element, Custom metadata or Diagnostics: the
// Video line says where to look and the captured frame is the Screenshot.
function formatVideoIssueContent(feedback: FeedbackForIssue): string {
  const lines = [
    quoteComment(feedback.comment),
    "",
    `**Video:** ${describeVideoLocation(feedback).join(" \u00b7 ")}`,
  ];

  if (feedback.screenshotUrl) {
    lines.push("", `![Screenshot](${feedback.screenshotUrl})`);
  }

  lines.push("", `**Reported by:** ${feedback.reviewerName}`);

  const envParts = environmentParts(feedback);
  if (envParts.length > 0) {
    lines.push("", `**Environment:** ${envParts.join(" \u00b7 ")}`);
  }

  return lines.join("\n");
}

// The Video line's parts (title, time, position on the frame), shared by every
// Tracker's video variant so GitHub, Linear and Jira say the same thing.
export function describeVideoLocation(
  feedback: Pick<
    FeedbackForIssue,
    | "videoTitle"
    | "startMs"
    | "endMs"
    | "frameX"
    | "frameY"
    | "frameWidth"
    | "frameHeight"
  >,
): string[] {
  const videoParts: string[] = [];
  if (feedback.videoTitle) videoParts.push(feedback.videoTitle);
  if (feedback.startMs != null) {
    videoParts.push(
      describeVideoFeedbackTime(feedback.startMs, feedback.endMs ?? null),
    );
  }
  const position = describeVideoSelection(
    readVideoSelection({
      frameX: feedback.frameX ?? null,
      frameY: feedback.frameY ?? null,
      frameWidth: feedback.frameWidth ?? null,
      frameHeight: feedback.frameHeight ?? null,
    }),
  );
  if (position) videoParts.push(position);

  return videoParts;
}

function quoteComment(comment: string) {
  return comment
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
}

function environmentParts(feedback: FeedbackForIssue) {
  const parts: string[] = [];
  if (feedback.browserName) {
    parts.push(
      feedback.browserName +
        (feedback.browserVersion ? ` ${feedback.browserVersion}` : ""),
    );
  }
  if (feedback.os) parts.push(feedback.os);
  if (feedback.viewportWidth && feedback.viewportHeight) {
    parts.push(`${feedback.viewportWidth} \u00d7 ${feedback.viewportHeight}`);
  }
  return parts;
}

function dashboardFooter(dashboardUrl: string) {
  return `<sub><a href="https://faster-fixes.com">Faster Fixes</a> \u00b7 <a href="${dashboardUrl}">View in dashboard</a></sub>`;
}
