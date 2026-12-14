import {
  describeSelectionArea,
  fitTimeline,
  type FeedbackTitleSource,
  formatCustomMetadataLines,
  formatDiagnosticTrailLines,
  formatNarratedRecordingDuration,
  formatTimelineLines,
  formatTimelineNotes,
  getFeedbackTitle,
  isShortTimelineEntry,
  mergeDiagnosticTrail,
  readPageSelection,
  type RecordingTimeline,
  type RecordingTimelineEntry,
  type TimelineClock,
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

const NARRATED_TIMELINE_SCOPE_LINE =
  "Steps, errors, warnings and failed requests. The full log is in Faster Fixes.";

const NARRATED_DIAGNOSTICS_SCOPE_LINE =
  "Errors, warnings and failed requests. The full log is in Faster Fixes.";

/** The left-out line of an Issue's Timeline, on every Tracker. */
export function issueTimelineLeftOut(
  diagnosticTrail: DiagnosticTrail | null | undefined,
): TimelineLeftOut {
  return { fullLog: ISSUE_FULL_LOG_SENTENCE, diagnosticTrail };
}

/** A timeline entry an Issue may carry: never a sentence said (ADR-0028). */
export type IssueTimelineEntry = Exclude<
  RecordingTimelineEntry,
  { kind: "voice" }
>;

export type IssueTimeline = Omit<RecordingTimeline, "entries"> & {
  entries: IssueTimelineEntry[];
};

/** A merged timeline without its sentences, as an Issue may carry it. */
export function toIssueTimeline(timeline: RecordingTimeline): IssueTimeline {
  return {
    ...timeline,
    entries: timeline.entries.filter(
      (entry): entry is IssueTimelineEntry => entry.kind !== "voice",
    ),
  };
}

export type IssueRecording = {
  form: "automatic" | "narrated";
  playerUrl: string;
  durationMs: number;
  /** Epoch milliseconds; `null` when the file cannot be read. */
  startedAt: number | null;
  // `null` when the file cannot be read: Diagnostics is rendered instead.
  timeline: IssueTimeline | null;
};

export type FeedbackForIssue = {
  id: string;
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
  diagnosticTrail?: DiagnosticTrail | null;
  customMetadata?: CustomMetadata | null;
  projectId: string;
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

export function formatIssueTitle(feedback: FeedbackTitleSource): string {
  return truncateTitle(getFeedbackTitle(feedback));
}

function truncateTitle(description: string): string {
  if (description.length <= 80) return description;

  const truncated = description.slice(0, 80);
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

  // Only a note is quoted: a first sentence or a label is a title (ADR-0028).
  const lines: string[] = hasNote(feedback.description)
    ? [quoteDescription(feedback.description), ""]
    : [];

  // Page URL
  if (feedback.pageUrl) {
    const displayUrl = feedback.pageUrl.replace(/^https?:\/\//, "");
    lines.push(`**Page:** [${displayUrl}](${feedback.pageUrl})`);
  }

  // A narrated Recording has no Selection to point at.
  if (feedback.recording?.form !== "narrated") {
    lines.push(...selectionLines(feedback));
  }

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
// A narrated Feedback never prints its whole Trail: its block is short.
function diagnosticsOrTimelineLines(
  feedback: FeedbackForIssue,
  timelineMaxCharacters: number,
): string[] {
  const block = issueTimelineBlock(feedback);
  if (block) {
    const fitted = fitTimeline(
      block.timeline,
      timelineMaxCharacters,
      (cut) => block.render(cut).join("\n").length,
    );
    return [
      "",
      "<details>",
      `<summary>${block.describe(fitted)}</summary>`,
      "",
      ...block.render(fitted),
      "",
      "</details>",
    ];
  }
  if (isNarratedFeedback(feedback)) return [];

  const lines: string[] = [];
  const diagnosticLines = formatDiagnosticTrailLines(feedback.diagnosticTrail);
  if (diagnosticLines.length > 0) {
    const consoleCount = feedback.diagnosticTrail?.console.length ?? 0;
    const networkCount = feedback.diagnosticTrail?.network.length ?? 0;
    lines.push("");
    lines.push("<details>");
    lines.push(
      `<summary>${describeDiagnostics(consoleCount, networkCount)}</summary>`,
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

/**
 * The Timeline an Issue gives of a Recording, ready to fit, on every Tracker:
 * every entry of an automatic one; a narrated one's short Timeline, timed from
 * its start by `clock` and followed by `scopeLine`. `null` when there is
 * nothing to list.
 */
export function prepareIssueTimeline(
  feedback: Pick<FeedbackForIssue, "videoId" | "recording">,
): {
  timeline: IssueTimeline;
  clock: TimelineClock | undefined;
  scopeLine: string | null;
} | null {
  const recording = feedback.recording;
  if (feedback.videoId || !recording?.timeline) return null;

  if (recording.form !== "narrated") {
    const timeline = recording.timeline;
    if (timeline.entries.length === 0) return null;
    return { timeline, clock: undefined, scopeLine: null };
  }

  // Filtered here too: the type keeps sentences out, this keeps out the rest.
  const timeline = {
    ...recording.timeline,
    entries: recording.timeline.entries.filter(isShortTimelineEntry),
  };
  if (timeline.entries.length === 0) return null;
  return {
    timeline,
    clock:
      recording.startedAt === null
        ? undefined
        : { startedAt: recording.startedAt },
    scopeLine: NARRATED_TIMELINE_SCOPE_LINE,
  };
}

/** Whether the Feedback carries, or carried, a narrated Recording. */
export function isNarratedFeedback(
  feedback: Pick<
    FeedbackForIssue,
    "videoId" | "recording" | "narratedRecordingRemoved"
  >,
): boolean {
  if (feedback.videoId) return false;
  if (feedback.recording) return feedback.recording.form === "narrated";
  return feedback.narratedRecordingRemoved === true;
}

/**
 * The Diagnostics an Issue gives of a narrated Feedback whose Recording gives
 * no Timeline (events file unreadable, or Recording removed), on every
 * Tracker: the Trail's console errors and warnings and failed requests, as
 * timeline entries the cut can give up by class. `null` when the Feedback is
 * not of that kind or there is nothing to list.
 */
export function prepareIssueShortDiagnostics(
  feedback: Pick<
    FeedbackForIssue,
    "videoId" | "recording" | "narratedRecordingRemoved" | "diagnosticTrail"
  >,
): { timeline: IssueTimeline; scopeLine: string } | null {
  if (!isNarratedFeedback(feedback) || feedback.recording?.timeline) {
    return null;
  }
  // The reference instant is unused: the block is grouped, not timed.
  const entries = mergeDiagnosticTrail(feedback.diagnosticTrail, 0).filter(
    (entry): entry is IssueTimelineEntry =>
      entry.kind !== "voice" && isShortTimelineEntry(entry),
  );
  if (entries.length === 0) return null;
  return {
    timeline: { entries, droppedCount: 0, afterSelectionCount: 0 },
    scopeLine: NARRATED_DIAGNOSTICS_SCOPE_LINE,
  };
}

/** The Trail's entries a cut short Diagnostics block still lists, in order. */
export function keptDiagnosticTrail(timeline: IssueTimeline): DiagnosticTrail {
  const trail: DiagnosticTrail = { console: [], network: [] };
  for (const entry of timeline.entries) {
    if (entry.kind === "console") trail.console.push(entry.entry);
    if (entry.kind === "network") trail.network.push(entry.entry);
  }
  return trail;
}

export function describeDiagnostics(
  consoleCount: number,
  networkCount: number,
) {
  return `Diagnostics (${consoleCount} console, ${networkCount} network)`;
}

function issueTimelineBlock(feedback: FeedbackForIssue): {
  timeline: IssueTimeline;
  describe: (timeline: IssueTimeline) => string;
  render: (timeline: IssueTimeline) => string[];
} | null {
  const leftOut = issueTimelineLeftOut(feedback.diagnosticTrail);
  const prepared = prepareIssueTimeline(feedback);
  if (prepared) {
    const { timeline, clock, scopeLine } = prepared;
    return {
      timeline,
      describe: describeTimeline,
      render: (cut) => [
        ...formatTimelineLines(cut, leftOut, clock),
        ...(scopeLine ? ["", scopeLine] : []),
      ],
    };
  }

  const diagnostics = prepareIssueShortDiagnostics(feedback);
  if (!diagnostics) return null;
  return {
    timeline: diagnostics.timeline,
    describe: (cut) => {
      const kept = keptDiagnosticTrail(cut);
      return describeDiagnostics(kept.console.length, kept.network.length);
    },
    render: (cut) => {
      const notes = formatTimelineNotes(cut, leftOut);
      const trailLines = formatDiagnosticTrailLines(keptDiagnosticTrail(cut));
      // The grouped lines may end blank: one blank line before the scope line.
      while (trailLines.at(-1) === "") trailLines.pop();
      return [
        ...notes,
        ...(notes.length > 0 ? [""] : []),
        ...trailLines,
        "",
        diagnostics.scopeLine,
      ];
    },
  };
}

function formatRecordingLine({ form, playerUrl, durationMs }: IssueRecording) {
  if (form === "narrated") {
    return `**Narrated recording:** [Play in Faster Fixes](${playerUrl}) \u00b7 ${formatNarratedRecordingDuration(durationMs)}`;
  }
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
 * The length of the lines of the Timeline, or of a narrated Feedback's short
 * Diagnostics, in an Issue body when nothing is cut, `0` when the body has
 * neither: what a Tracker subtracts to learn what the
 * rest of its description leaves for the block.
 */
export function measureIssueTimelineLines(feedback: FeedbackForIssue): number {
  const block = issueTimelineBlock(feedback);
  return block ? block.render(block.timeline).join("\n").length : 0;
}

// A video Feedback has no page, element, Custom metadata or Diagnostics: the
// Video line says where to look and the captured frame is the Screenshot.
function formatVideoIssueContent(feedback: FeedbackForIssue): string {
  const lines = [
    quoteDescription(feedback.description),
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

export function hasNote(description: string) {
  return description.trim() !== "";
}

function quoteDescription(description: string) {
  return description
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
