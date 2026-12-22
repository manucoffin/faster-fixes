export type WidgetPosition =
  | "bottom-right"
  | "bottom-left"
  | "top-right"
  | "top-left"
  | "middle-right"
  | "middle-left";

export type FeedbackStatus = "new" | "in_progress" | "resolved" | "closed";

export type WidgetConfig = {
  enabled: boolean;
  branding: boolean;
  /**
   * Whether the narrated Recording is offered. Absent from a server older than
   * the feature, which means not offered.
   */
  narratedRecordingOffered?: boolean;
  /** The longest narrated Recording the server takes, in seconds. */
  narratedRecordingMaxDurationSeconds?: number;
  /**
   * Whether the server takes Attachments from the Widget. Absent from a
   * server older than the feature, which means not offered.
   */
  attachmentsOffered?: boolean;
  /**
   * Whether the server reads and posts the Replies of a Reviewer's own
   * Feedback. Absent from a server older than the feature, which means not
   * offered.
   */
  conversationOffered?: boolean;
  /**
   * Whether the page is on an Open origin, where anyone can give Feedback
   * without a link. Absent from a server older than Open origins.
   */
  openOrigin?: boolean;
  /**
   * Whether every visitor reads the Feedback of others. Told on an Open
   * origin only.
   */
  sharedReview?: boolean;
  /**
   * What the Reviewer token sent is worth here: `unknown` when none was sent
   * or the server knows none such. Absent from a server older than Open
   * origins, which means the token is taken as it always was.
   */
  reviewer?: ReviewerTokenStatus;
};

export type ReviewerTokenStatus = "accepted" | "deactivated" | "unknown";

/**
 * What the visitor operation answers a browser with no Reviewer token: the
 * config when the origin is open to anyone, else nothing more.
 */
export type VisitorAccess =
  | { open: false }
  | { open: true; config: WidgetConfig };

/** The Reviewer a browser became on an Open origin. */
export type CreateReviewerResponse = {
  reviewer: FeedbackReviewer;
};

/** A file a Reviewer attached to a Feedback, as the Widget API returns it. */
export type FeedbackAttachment = {
  id: string;
  filename: string;
  contentType: string;
  /** In bytes. */
  size: number;
  /** A signed download URL. */
  url: string;
};

/** One file the Widget uploads before the Feedback it is attached to exists. */
export type AttachmentUpload = {
  file: Blob;
  filename: string;
  /** A type of the closed list, read from the file name's extension. */
  contentType: string;
};

export type FeedbackReviewer = {
  id: string;
  name: string;
};

export type FeedbackItem = {
  id: string;
  status: FeedbackStatus;
  comment: string;
  pageUrl: string;
  clickX: number | null;
  clickY: number | null;
  selector: string | null;
  screenshotUrl: string | null;
  reviewer: FeedbackReviewer;
  createdAt: string;
  metadata?: Record<string, unknown> | null;
  /**
   * The narrated Recording this Feedback is about, which then has no Selection.
   * `null` or absent for any other Feedback, and from a server older than it.
   */
  narratedRecording?: { durationMs: number } | null;
  /** Absent when the Feedback has none, and from a server older than them. */
  attachments?: FeedbackAttachment[];
  /**
   * Whether the Reviewer of the token is this Feedback's own Reviewer. Display
   * only: the server checks it again on every change. Absent from a server
   * older than it, which the Widget treats as today, Edit and Delete drawn.
   */
  own?: boolean;
};

export type FeedbackListResponse = {
  feedback: FeedbackItem[];
};

/** Who wrote a Reply: the team, or the Reviewer of the Feedback. */
export type ReplyAuthor = {
  kind: "team" | "reviewer";
  name: string;
};

/** A Reply under a Reviewer's own Feedback, as the Widget API returns it. */
export type Reply = {
  id: string;
  /** Markdown, empty when the Reply is made of files alone. */
  body: string;
  author: ReplyAuthor;
  createdAt: string;
  /** Absent when the Reply has none. */
  attachments?: FeedbackAttachment[];
};

export type ReplyListResponse = {
  /** Oldest first. */
  replies: Reply[];
};

/** A Reply to post: a text, the ids of uploaded Attachments, or both. */
export type CreateReplyData = {
  body?: string;
  attachments?: string[];
};

export type ConsoleLevel = "log" | "info" | "warn" | "error" | "debug";

export type ConsoleEntry = {
  level: ConsoleLevel;
  message: string;
  timestamp: number;
  /** How many consecutive identical messages this entry stands for. */
  count?: number;
};

export type NetworkEntry = {
  method: string;
  url: string;
  status: number;
  duration: number;
  timestamp: number;
};

export type DiagnosticTrail = {
  console: ConsoleEntry[];
  network: NetworkEntry[];
  /** Entries left out of each stream to keep the Trail within its budget. */
  leftOut?: { console: number; network: number };
};

export type CustomMetadataValue = string | number | boolean | null;

// Flat key/value pairs the host site declares; see normalizeCustomMetadata for
// the limits the Widget and the server both apply.
export type CustomMetadata = Record<string, CustomMetadataValue>;

type ViewportRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/** The clicked element's box and the click point inside it. */
export type ElementSelectionGeometry = {
  viewport: { width: number; height: number };
  element: ViewportRect;
  click: { x: number; y: number };
};

/** The rectangle the Reviewer dragged; its container is kept in the element fields. */
export type AreaSelectionGeometry = {
  viewport: { width: number; height: number };
  area: ViewportRect;
};

/**
 * Where the Selection sat in the Reviewer's viewport when they made it, in
 * viewport CSS pixels. Stored under the `selection` key of the Feedback
 * metadata so the inbox can draw the Selection frame over the Screenshot.
 * The form is told apart by its content: `element` and `click`, or `area`.
 */
export type SelectionGeometry =
  | ElementSelectionGeometry
  | AreaSelectionGeometry;

export type CreateFeedbackData = {
  comment: string;
  pageUrl: string;
  selector?: string;
  clickX?: number;
  clickY?: number;
  browserName?: string;
  browserVersion?: string;
  os?: string;
  viewportWidth?: number;
  viewportHeight?: number;
  metadata?: Record<string, unknown>;
  diagnosticTrail?: DiagnosticTrail;
  customMetadata?: CustomMetadata;
  /** Declares that a Recording upload follows the creation. */
  recordingFollows?: boolean;
  /** The ids of the Attachments the Widget uploaded for this Feedback. */
  attachments?: string[];
};

/** What travels with a Recording file, beside the gzip body itself. */
export type RecordingDetails = {
  durationMs: number;
  /** The replay format version the Widget wrote the events in. */
  formatVersion: number;
};

/** One audio segment of a narrated Recording, described beside its bytes. */
export type NarratedRecordingAudioSegment = {
  /** As `MediaRecorder` reported it, codecs included. */
  contentType: string;
  /** On the Recording's clock: wall-clock milliseconds, as its events. */
  startedAt: number;
  durationMs: number;
};

/** What the Reviewer's browser says about the language they speak. */
export type LanguageHint = {
  languages: string[];
  documentLang?: string;
};

/** The Feedback data of a narrated Recording upload, sent as its `data` part. */
export type NarratedRecordingData = {
  /** The written note, empty or absent when the Reviewer only spoke. */
  comment?: string;
  /** The page where the Recording started. */
  pageUrl: string;
  browserName?: string;
  browserVersion?: string;
  os?: string;
  viewportWidth?: number;
  viewportHeight?: number;
  metadata?: Record<string, unknown>;
  diagnosticTrail?: DiagnosticTrail;
  customMetadata?: CustomMetadata;
  durationMs: number;
  /** The events format version the Widget wrote the events in. */
  formatVersion: number;
  languageHint?: LanguageHint;
  /** In the order of `NarratedRecordingUpload.audio`. */
  audioSegments: NarratedRecordingAudioSegment[];
};

export type NarratedRecordingUpload = {
  /** Generated when the Recording started; a retry sends the same one. */
  recordingId: string;
  data: NarratedRecordingData;
  /** The gzipped events file. */
  events: Blob;
  /** One Blob per audio segment, in the order of `data.audioSegments`. */
  audio: Blob[];
};

export type NarratedRecordingUploadOptions = {
  /** Called with the share of the body sent so far, from 0 to 1. */
  onProgress?: (fraction: number) => void;
};

/**
 * How a narrated Recording upload ended. The Plan refusal is final, any other
 * failure (a network error included) may be retried with the same identifier.
 */
export type NarratedRecordingUploadResult =
  | { outcome: "sent"; feedback: CreateFeedbackResponse }
  | { outcome: "plan-refused" }
  | { outcome: "failed"; status: number };

export type UpdateFeedbackData = {
  comment: string;
  /**
   * Attachments of the Feedback to remove for good. Nothing can be added to a
   * submitted Feedback. A server older than Attachments ignores the field.
   */
  removeAttachments?: string[];
};

export type CreateFeedbackResponse = FeedbackItem;

export type UpdateFeedbackResponse = {
  id: string;
  comment: string;
  updatedAt: string;
};

export type ApiErrorResponse = {
  error: string;
  details?: unknown;
};

/**
 * Common shape implemented by any feedback backend. The default
 * implementation is `FasterFixesClient` (HTTP against the hosted API);
 * alternative implementations can target localStorage, in-memory state,
 * or a mock for tests.
 */
export type FeedbackClient = {
  /** With a token, the answer says what the token is worth on this origin. */
  getConfig(reviewerToken?: string): Promise<WidgetConfig>;
  /**
   * With no token, the Feedback a visitor of an Open origin may read: every
   * Feedback of the Project with Shared review on.
   */
  getFeedback(
    reviewerToken: string | null,
    url?: string,
  ): Promise<FeedbackListResponse>;
  /**
   * Optional so a client injected before Open origins existed, such as the
   * marketing demo's, keeps compiling: without it, a browser with no token
   * sees no Widget.
   */
  getVisitorAccess?(): Promise<VisitorAccess>;
  /**
   * Optional for the same reason as `getVisitorAccess`. Makes the Reviewer of
   * `secret`, a token the browser generated, on an Open origin. The same
   * secret sent again resolves with the same Reviewer.
   */
  createReviewer?(
    name: string,
    secret: string,
  ): Promise<CreateReviewerResponse>;
  createFeedback(
    data: CreateFeedbackData,
    reviewerToken: string,
    screenshot?: Blob,
  ): Promise<CreateFeedbackResponse>;
  updateFeedback(
    id: string,
    data: UpdateFeedbackData,
    reviewerToken: string,
  ): Promise<UpdateFeedbackResponse>;
  deleteFeedback(id: string, reviewerToken: string): Promise<void>;
  attachScreenshot(
    feedbackId: string,
    screenshot: Blob,
    reviewerToken: string,
  ): Promise<void>;
  /**
   * Optional so a client injected before Recording existed keeps working: the
   * Widget attaches no Recording when it is absent.
   */
  attachRecording?(
    feedbackId: string,
    recording: Blob,
    details: RecordingDetails,
    reviewerToken: string,
  ): Promise<void>;
  /**
   * Optional so a client injected before the narrated Recording existed, such
   * as the marketing demo's, keeps compiling: the Widget does not offer the
   * narrated Recording when it is absent.
   */
  sendNarratedRecording?(
    upload: NarratedRecordingUpload,
    reviewerToken: string,
    options?: NarratedRecordingUploadOptions,
  ): Promise<NarratedRecordingUploadResult>;
  /**
   * Optional so a client injected before Attachments existed keeps compiling:
   * the Widget does not offer Attachments when it is absent. Rejects when the
   * server refused or could not store the file.
   */
  uploadAttachment?(
    upload: AttachmentUpload,
    reviewerToken: string,
  ): Promise<FeedbackAttachment>;
  /**
   * Optional so a client injected before the conversation existed, such as
   * the marketing demo's, keeps compiling: the Widget offers no conversation
   * when it is absent. Rejects when the Feedback is not the Reviewer's own.
   */
  getReplies?(
    feedbackId: string,
    reviewerToken: string,
  ): Promise<ReplyListResponse>;
  /**
   * Optional for the same reason as `getReplies`. Resolves with the Reply the
   * server stored.
   */
  createReply?(
    feedbackId: string,
    data: CreateReplyData,
    reviewerToken: string,
  ): Promise<Reply>;
};
