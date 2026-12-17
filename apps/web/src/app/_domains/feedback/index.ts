// Public surface of the feedback domain.
export {
  FeedbackStatusEnum,
  OPEN_FEEDBACK_STATUSES,
} from "./_helpers/feedback-status";
export type { FeedbackStatus } from "./_types/feedback-status";
export {
  FEEDBACK_PRIORITIES,
  type FeedbackPriority,
} from "./_helpers/feedback-priority";
export {
  CALENDAR_DAY_MESSAGE,
  isCalendarDay,
  isFeedbackOverdue,
} from "./_helpers/feedback-due-date";
export type { ActorOf } from "./_types/actor";
export type { ActivityCitedIssue } from "./_types/activity-entry";
export { toAwaitingReplyOnStatusChange } from "./_helpers/awaiting-reply";
export { buildFeedbackDashboardUrl } from "./_helpers/build-feedback-dashboard-url";
export {
  becomesResolved,
  toResolutionNoticeOnStatusChange,
} from "./_helpers/resolution-notice";
export {
  readFixedActorName,
  toActivityEntryRow,
} from "./_helpers/activity-actor";
export {
  fromLegacyFeedbackStatus,
  LegacyFeedbackStatusEnum,
  toLegacyFeedbackStatus,
} from "./_helpers/legacy-feedback-status";
export type { GetFeedbackOutput } from "./_services/get-feedback";
export type { VideoRead } from "./_services/_video-read";
export type { CommentRead } from "./_services/_comment-read";
export type { ListActivityOutput } from "./_services/list-activity";
export type { AttachmentRead } from "./_services/_attachment-read";
export {
  AttachmentNotAttachableError,
  BatchItemAttachmentError,
  CommentWouldBeEmptyError,
} from "./_helpers/attachment-refusal";
export {
  ATTACHMENT_CONTENT_TYPES,
  ATTACHMENT_FILENAME_MAX_LENGTH,
  ATTACHMENT_MAX_SIZE,
  ATTACHMENTS_PER_PARENT,
  attachmentFileErrors,
} from "./_helpers/attachment-types";
export {
  AssigneeNotFoundError,
  BatchItemTriageError,
  isTriageRefusal,
  LabelNotFoundError,
  TooManyLabelsError,
} from "./_helpers/triage-refusal";
export {
  LABEL_COLORS,
  LABEL_NAME_MAX_LENGTH,
  LabelNameSchema,
  LABELS_PER_ORGANIZATION,
} from "./_helpers/feedback-label";
export {
  LabelLimitReachedError,
  LabelNameTakenError,
  LabelsCoverageRequiredError,
} from "./_helpers/label-refusal";
export { COMMENT_BODY_MAX_LENGTH } from "./_helpers/comment-visibility";
export { toLegacyFeedbackDescription } from "./_helpers/legacy-feedback-description";
export {
  formatCustomMetadataLines,
  formatDiagnosticTrailLines,
  formatFeedbackAsMarkdown,
} from "./_helpers/format-feedback-markdown";
export { fitTimeline, isShortTimelineEntry } from "./_helpers/cut-timeline";
export { toAgentFeedbackListItem } from "./_helpers/agent-feedback-serializer";
export { readAgentTranscript } from "./_helpers/read-agent-transcript";
export { formatConsoleRepeat } from "./_helpers/format-diagnostic-entry";
export {
  formatTimelineLines,
  formatTimelineNotes,
  formatTimelineStep,
  formatTimelineTime,
  type TimelineClock,
  type TimelineLeftOut,
} from "./_helpers/format-timeline-lines";
export {
  mergeDiagnosticTrail,
  mergeRecordingTimeline,
  type RecordingTimeline,
  type RecordingTimelineEntry,
} from "./_helpers/merge-recording-timeline";
export {
  type CachedRecordingSteps,
  readCachedRecordingSteps,
} from "./_helpers/read-cached-recording-steps";
export {
  NARRATED_RECORDING_MAX_DURATION_SECONDS,
  RECORDING_FORMAT_VERSION_BY_FORM,
  RECORDING_MAX_DECOMPRESSED_BYTES,
} from "./_helpers/recording-format";
export {
  describeSelectionArea,
  readPageSelection,
} from "./_helpers/read-page-selection";
export {
  RECORDING_STEPS_VERSION,
  readRecordingSteps,
} from "./_helpers/read-recording-steps";
export {
  FEEDBACK_TITLE_TRANSCRIPT_SELECT,
  type FeedbackTitleOrigin,
  type FeedbackTitleSource,
  formatNarratedRecordingDuration,
  getFeedbackTitle,
  readFeedbackTitle,
  readTitleFirstSentence,
} from "./_helpers/get-feedback-title";
export { formatConversationMarkdown } from "./_helpers/format-conversation-markdown";
export { formatAttachmentsMarkdown } from "./_helpers/format-attachments-markdown";
export { buildFeedbackLinkUrl } from "./_helpers/feedback-link";
export {
  FeedbackReviewerInactiveError,
  FeedbackReviewerNotAllowedError,
} from "./_helpers/feedback-reviewer-refusal";
