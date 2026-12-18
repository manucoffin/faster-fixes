export { FasterFixesClient, ApiError } from "./client.js";
export type { ClientOptions } from "./client.js";

export type {
  WidgetConfig,
  ReviewerTokenStatus,
  VisitorAccess,
  CreateReviewerResponse,
  WidgetPosition,
  FeedbackStatus,
  FeedbackItem,
  FeedbackAttachment,
  AttachmentUpload,
  FeedbackReviewer,
  FeedbackListResponse,
  Reply,
  ReplyAuthor,
  ReplyListResponse,
  CreateReplyData,
  CreateFeedbackData,
  UpdateFeedbackData,
  RecordingDetails,
  NarratedRecordingAudioSegment,
  NarratedRecordingData,
  NarratedRecordingUpload,
  NarratedRecordingUploadOptions,
  NarratedRecordingUploadResult,
  LanguageHint,
  CreateFeedbackResponse,
  UpdateFeedbackResponse,
  ApiErrorResponse,
  FeedbackClient,
  ConsoleLevel,
  ConsoleEntry,
  NetworkEntry,
  DiagnosticTrail,
  CustomMetadata,
  CustomMetadataValue,
  SelectionGeometry,
  ElementSelectionGeometry,
  AreaSelectionGeometry,
} from "./types.js";

export {
  FEEDBACK_STATUSES,
  WIDGET_POSITIONS,
  STATUS_COLORS,
  DEFAULT_API_ORIGIN,
  DEFAULT_WIDGET_COLOR,
  DEFAULT_WIDGET_POSITION,
  DEFAULT_LABELS,
  STORAGE_KEY_TOKEN,
  URL_PARAM_TOKEN,
  URL_PARAM_FEEDBACK,
  DIAGNOSTICS_MAX_ENTRIES,
  DIAGNOSTICS_MAX_MESSAGE_BYTES,
  DIAGNOSTICS_REDACT_PARAMS,
  REPLY_BODY_MAX_LENGTH,
  CUSTOM_METADATA_MAX_KEYS,
  CUSTOM_METADATA_MAX_KEY_LENGTH,
  CUSTOM_METADATA_MAX_VALUE_LENGTH,
} from "./constants.js";
export type { Labels } from "./constants.js";

export {
  ATTACHMENT_EXTENSIONS_BY_TYPE,
  ATTACHMENT_PICKER_ACCEPT,
  ATTACHMENTS_PER_PARENT,
  WIDGET_ATTACHMENT_MAX_SIZE,
  getAttachmentContentType,
} from "./attachments.js";
export type { AttachmentContentType } from "./attachments.js";

export { createDiagnosticsRecorder } from "./diagnostics/recorder.js";
export type {
  DiagnosticEntry,
  DiagnosticsRecorder,
  DiagnosticsRecorderOptions,
} from "./diagnostics/recorder.js";
export { redactUrl, isSensitiveParam } from "./diagnostics/redact.js";

export { normalizeCustomMetadata } from "./custom-metadata.js";
export type {
  CustomMetadataWarning,
  NormalizedCustomMetadata,
} from "./custom-metadata.js";

export { resolveReviewerToken } from "./utils/token.js";
export { readUrlParam, withoutUrlParams } from "./utils/url-param.js";
export {
  generateSelector,
  generateSelectors,
  resolveElement,
} from "./utils/selector.js";
export type { SelectorStrategies } from "./utils/selector.js";
export { captureElementContext } from "./utils/element-context.js";
export type { ElementContext } from "./utils/element-context.js";
export { getBrowserInfo } from "./utils/browser.js";
