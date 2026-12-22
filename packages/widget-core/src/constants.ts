import type { FeedbackStatus, WidgetPosition } from "./types.js";

export const FEEDBACK_STATUSES: FeedbackStatus[] = [
  "new",
  "in_progress",
  "resolved",
  "closed",
];

export const WIDGET_POSITIONS: WidgetPosition[] = [
  "bottom-right",
  "bottom-left",
  "top-right",
  "top-left",
  "middle-right",
  "middle-left",
];

export const STATUS_COLORS: Record<FeedbackStatus, string> = {
  new: "#ef4444",
  in_progress: "#f59e0b",
  resolved: "#22c55e",
  closed: "#6b7280",
};

export const DEFAULT_API_ORIGIN = "https://www.faster-fixes.com";

export const DEFAULT_WIDGET_COLOR = "#02527E";
export const DEFAULT_WIDGET_POSITION: WidgetPosition = "bottom-right";

export type Labels = {
  submitButton: string;
  cancelButton: string;
  textareaPlaceholder: string;
  // Unused by the Widget, kept so existing `labels` objects still type-check.
  successMessage: string;
  // Accessible name of the pin popover's close control.
  closeButton: string;
  retryButton: string;
  errorMessage: string;
  deleteConfirm: string;
  deleteButton: string;
  editButton: string;
  saveButton: string;
  showResolved: string;
  hideResolved: string;
  feedbackListTitle: string;
  emptyList: string;
  startFeedback: string;
  exitFeedbackMode: string;
  showFeedbackList: string;
  hideFeedbackList: string;
  showMarkers: string;
  hideMarkers: string;
  // Follows the cursor in feedback mode, naming both ways to make a Selection.
  annotationHint: string;
  // Text of the link to the product site shown when the Project has branding.
  brandingLink: string;
  // Receives the excerpt of the Feedback comment the pin stands for.
  pinAriaLabel: (commentExcerpt: string) => string;
  // Open origins. The name a visitor gives with their first Feedback, asked
  // until the browser has an identity.
  visitorName: string;
  // Under the name: who reads the Feedback, with Shared review on, then off.
  visibleToEveryone: string;
  visibleToTeam: string;
  // A limit reached, or the origin closed while the page was open.
  openFeedbackRefused: string;
  // Shown in the comment form when a Recording will be attached. Receives its
  // duration in whole seconds, at least 1.
  recordingIncluded: (seconds: number) => string;

  // Narrated Recording. Entry and the card before the start.
  narratedStart: string;
  narratedConsent: string;
  // Receives the maximum duration in whole minutes, at least 1.
  narratedLimits: (maxMinutes: number) => string;
  narratedStartButton: string;
  narratedMicrophonePromptTitle: string;
  narratedMicrophonePrompt: string;
  // Narrated Recording. The pill shown while recording.
  narratedStatus: string;
  narratedStop: string;
  narratedDiscard: string;
  narratedDiscardConfirm: string;
  // Receives the whole seconds left before the maximum duration.
  narratedTimeLeft: (seconds: number) => string;
  narratedResumed: string;
  narratedMicrophonePaused: string;
  // Narrated Recording. The card after the stop, while sending and after.
  narratedReadyTitle: string;
  narratedStoppedTitle: string;
  narratedUnsentTitle: string;
  narratedStoppedAtLimit: string;
  narratedStoppedOnPageLoad: string;
  // Formats a duration in whole seconds; its result feeds `narratedFallbackTitle`.
  narratedDuration: (seconds: number) => string;
  // Names a Feedback without a note in the Widget's list. Receives the
  // duration as formatted by `narratedDuration`.
  narratedFallbackTitle: (duration: string) => string;
  narratedNotePlaceholder: string;
  narratedSendButton: string;
  narratedSendCapturedButton: string;
  narratedDiscardButton: string;
  narratedRecordAgain: string;
  // Receives the upload progress as a whole percentage, 0 to 100.
  narratedSending: (percent: number) => string;
  narratedKeepPageOpen: string;
  narratedSent: string;
  narratedSendFailedTitle: string;
  narratedKeptLocally: string;
  narratedPlanRefused: string;
  // Narrated Recording. The microphone refused, or recording unavailable.
  narratedMicrophoneRefusedTitle: string;
  narratedMicrophoneRefused: string;
  narratedUnavailableTitle: string;
  narratedUnavailable: string;
  narratedCommentInstead: string;

  // Attachments in the comment form. Names the paperclip and the picker.
  attachFiles: string;
  // Receives the file name.
  removeAttachment: (name: string) => string;
  // Stands in place of the size while the file uploads.
  attachmentUploading: string;
  attachmentLimitReached: string;
  // Refusals, each receiving the file name.
  attachmentTypeRefused: (name: string) => string;
  attachmentTooLarge: (name: string) => string;
  attachmentFailed: (name: string) => string;
  // An image above 4 MB, downscaled before it uploads. Stands in place of the
  // size while it is resized.
  attachmentResizing: string;
  // Muted line once resized. Receives the file's new name and its original
  // size, formatted ("9.2 MB").
  attachmentResized: (name: string, originalSize: string) => string;
  // Refusals of an image above 4 MB, each receiving the file name.
  attachmentGifTooLarge: (name: string) => string;
  attachmentResizeFailed: (name: string) => string;

  // The conversation panel of the Reviewer's own Feedback. Names the panel
  // and titles the Feedback's card.
  conversationTitle: string;
  // The Status words of the panel's header, those of the Feedback page.
  statusNew: string;
  statusInProgress: string;
  statusResolved: string;
  statusArchived: string;
  // The Replies under the Feedback's card, and the lines standing in for them.
  repliesTitle: string;
  noReplies: string;
  repliesLoading: string;
  repliesFailed: string;
  // When a Reply was written, beside its author's name ("3 hours ago").
  replyTime: (date: Date) => string;
  // The reply field pinned at the bottom of the panel.
  replyPlaceholder: string;
  sendReply: string;
  replyFailed: string;
  // An image Attachment in the panel: its tile's name, receiving the file
  // name, and the link of its full-size view.
  openAttachmentImage: (name: string) => string;
  downloadAttachment: string;
  // Beside the toolbar when the Feedback a link names is deleted or hidden
  // from this Reviewer. Gives no reason, so it reveals neither.
  feedbackUnavailable: string;
};

const RELATIVE_UNITS = [
  ["year", 365 * 86_400],
  ["month", 30 * 86_400],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
] as const;

/** How long before `now` the date was, in the largest whole unit. */
function formatRelativeTime(date: Date, now: Date) {
  const seconds = (now.getTime() - date.getTime()) / 1000;
  for (const [unit, size] of RELATIVE_UNITS) {
    const count = Math.floor(seconds / size);
    if (count >= 1) return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
  }
  // Under a minute, or a date ahead of a slow device's clock.
  return "just now";
}

function formatNarratedDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return `${rest} s`;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
}

export const DEFAULT_LABELS: Labels = {
  submitButton: "Submit",
  cancelButton: "Cancel",
  textareaPlaceholder: "Describe the issue...",
  successMessage: "Feedback sent",
  closeButton: "Close",
  retryButton: "Retry",
  errorMessage: "Something went wrong",
  deleteConfirm: "Delete this feedback?",
  deleteButton: "Delete",
  editButton: "Edit",
  saveButton: "Save",
  showResolved: "Show resolved",
  hideResolved: "Hide resolved",
  feedbackListTitle: "Feedback",
  emptyList: "No feedback on this page",
  startFeedback: "Start feedback",
  exitFeedbackMode: "Exit feedback mode",
  showFeedbackList: "Show feedback list",
  hideFeedbackList: "Hide feedback list",
  showMarkers: "Show markers",
  hideMarkers: "Hide markers",
  annotationHint: "Click an element, or drag to select an area.",
  brandingLink: "Powered by FasterFixes",
  pinAriaLabel: (commentExcerpt) => `Feedback: ${commentExcerpt}`,
  visitorName: "Your name",
  visibleToEveryone: "Visible to the team and to anyone visiting this site.",
  visibleToTeam: "Visible to the team only.",
  openFeedbackRefused: "Feedback cannot be sent right now. Try again later.",
  // A warm buffer holds 30 to 60 seconds; a shorter one states its real length.
  recordingIncluded: (seconds) =>
    seconds >= 30
      ? "Includes the last minute on this page."
      : `Includes the last ${seconds === 1 ? "second" : `${seconds} seconds`} on this page.`,
  narratedStart: "Record with your voice",
  narratedConsent:
    "The page as displayed and your voice are recorded and sent to the team. What you type in fields is never captured.",
  narratedLimits: (maxMinutes) =>
    `Up to ${maxMinutes === 1 ? "1 minute" : `${maxMinutes} minutes`}. You can discard it before sending.`,
  narratedStartButton: "Start recording",
  narratedMicrophonePromptTitle: "Allow the microphone",
  narratedMicrophonePrompt:
    "Your browser is asking. A recording needs your voice.",
  narratedStatus: "Recording the page and your voice",
  narratedStop: "Stop recording",
  narratedDiscard: "Discard recording",
  narratedDiscardConfirm: "Discard?",
  narratedTimeLeft: (seconds) => `${seconds} s left`,
  narratedResumed: "Recording resumed.",
  narratedMicrophonePaused:
    "Microphone paused. Answer your browser to continue.",
  narratedReadyTitle: "Recording ready",
  narratedStoppedTitle: "Recording stopped",
  narratedUnsentTitle: "A recording was not sent",
  narratedStoppedAtLimit: "It stopped at the limit.",
  narratedStoppedOnPageLoad:
    "It stopped when the page changed and could not continue.",
  narratedDuration: formatNarratedDuration,
  narratedFallbackTitle: (duration) => `Recording, ${duration}`,
  narratedNotePlaceholder: "Add a note (optional)",
  narratedSendButton: "Send",
  narratedSendCapturedButton: "Send what was captured",
  narratedDiscardButton: "Discard",
  narratedRecordAgain: "Record again",
  narratedSending: (percent) => `Sending recording, ${percent}%`,
  narratedKeepPageOpen: "Keep this page open until it is sent.",
  narratedSent: "Recording sent.",
  narratedSendFailedTitle: "The recording could not be sent",
  narratedKeptLocally: "It is kept on this device for 24 hours.",
  narratedPlanRefused: "This site can no longer receive recordings.",
  narratedMicrophoneRefusedTitle: "The microphone is off",
  narratedMicrophoneRefused:
    "A recording needs your voice. Allow the microphone for this site in your browser, or leave a written comment.",
  narratedUnavailableTitle: "Recording is unavailable here",
  narratedUnavailable:
    "This site does not allow the microphone. You can leave a written comment.",
  narratedCommentInstead: "Comment on an element",
  attachFiles: "Attach files",
  removeAttachment: (name) => `Remove ${name}`,
  attachmentUploading: "Uploading…",
  attachmentLimitReached: "You can attach up to 5 files.",
  attachmentTypeRefused: (name) =>
    `${name} was not added. This file type is not supported.`,
  attachmentTooLarge: (name) =>
    `${name} was not added. Files other than images must be 4 MB or less.`,
  attachmentFailed: (name) => `${name} could not be added.`,
  attachmentResizing: "Resizing…",
  attachmentResized: (name, originalSize) =>
    `${name} was resized from ${originalSize} to fit the 4 MB limit.`,
  attachmentGifTooLarge: (name) =>
    `${name} was not added. GIF files must be 4 MB or less.`,
  attachmentResizeFailed: (name) =>
    `${name} was not added. This image could not be resized.`,
  conversationTitle: "Your feedback",
  statusNew: "New",
  statusInProgress: "In Progress",
  statusResolved: "Resolved",
  statusArchived: "Archived",
  repliesTitle: "Replies",
  noReplies: "No replies yet.",
  repliesLoading: "Loading replies…",
  repliesFailed: "The replies could not be loaded.",
  replyTime: (date) => formatRelativeTime(date, new Date()),
  replyPlaceholder: "Write a reply",
  sendReply: "Send reply",
  replyFailed: "Your reply was not sent. Try again.",
  openAttachmentImage: (name) => `Open ${name}`,
  downloadAttachment: "Download",
  feedbackUnavailable: "This feedback is no longer available.",
};

export const STORAGE_KEY_TOKEN = "ff_reviewer_token";
export const URL_PARAM_TOKEN = "ff_token";
// Names the Feedback the Widget opens, set by the Feedback page's "Open on the site" link.
export const URL_PARAM_FEEDBACK = "ff_feedback";

// Diagnostic Trail (console + network capture) bounds and redaction denylist.
// Independent ring per stream; oldest entries drop once full.
export const DIAGNOSTICS_MAX_ENTRIES = 50;
export const DIAGNOSTICS_MAX_MESSAGE_BYTES = 2048;

// Param names whose *values* are redacted from captured network URLs. Compared
// after lowercasing and stripping `_`/`-`, so `access_token` matches here.
export const DIAGNOSTICS_REDACT_PARAMS = [
  "token",
  "accesstoken",
  "refreshtoken",
  "idtoken",
  "key",
  "apikey",
  "secret",
  "clientsecret",
  "password",
  "passwd",
  "pwd",
  "auth",
  "authorization",
  "bearer",
  "session",
  "sessionid",
  "sid",
  "signature",
  "sig",
  "email",
  "jwt",
] as const;

/** The longest Reply text the server takes, in characters. */
export const REPLY_BODY_MAX_LENGTH = 10_000;

/** Custom metadata keeps at most 50 keys; later keys are dropped in declared order. */
export const CUSTOM_METADATA_MAX_KEYS = 50;
/** Custom metadata keys longer than 40 characters are truncated. */
export const CUSTOM_METADATA_MAX_KEY_LENGTH = 40;
/** Custom metadata string values longer than 500 characters are truncated. */
export const CUSTOM_METADATA_MAX_VALUE_LENGTH = 500;
