// What the Widget knows of the recorder file. Types only, so importing them
// never pulls the recorder into the script every visitor downloads.
import type {
  DiagnosticTrail,
  DiagnosticsRecorder,
  FeedbackClient,
  NarratedRecordingData,
  NarratedRecordingUploadResult,
} from "@fasterfixes/core";

/** A Recording's file, ready to upload, with what travels beside it. */
export type RecordingFile = {
  /** The events as a gzip-compressed JSON array. */
  file: Blob;
  durationMs: number;
  formatVersion: number;
};

/** A Recording in progress on the page, from mount to destroy. */
export type PageRecording = {
  /**
   * Copies the buffer as of now and suspends recording until `resume`. The
   * copy compresses in the background; never rejects, and resolves to `null`
   * when there is nothing to send or it does not fit the cap.
   */
  take: () => Promise<RecordingFile | null>;
  /** Records again after `take`. Does nothing when not suspended. */
  resume: () => void;
  /**
   * Hands the page's events to `sink` from now on, starting with a full
   * snapshot, and empties the buffer. The returned function hands them back
   * and starts the buffer over with a fresh snapshot. `null` when the page is
   * not being recorded, or already narrated.
   */
  narrate: (sink: (event: unknown) => void) => (() => void) | null;
  stop: () => void;
};

/** An audio segment of a narrated Recording, as the browser recorded it. */
export type NarratedAudio = {
  bytes: Uint8Array<ArrayBuffer>;
  /** As `MediaRecorder` reported it, codecs included. */
  contentType: string;
  /** On the Recording's clock: wall-clock milliseconds, as its events. */
  startedAt: number;
  durationMs: number;
};

/**
 * What the origin's local store holds of a stopped take, until it is sent or
 * dropped. Never rejects.
 */
export type NarratedKept = {
  writeNote: (note: string) => Promise<boolean>;
  /** Records the request, with the Trail as it stands. */
  requestSend: () => Promise<boolean>;
  /** Erases the take from the origin. Idempotent. */
  erase: () => Promise<void>;
};

/** A narrated Recording once stopped: nothing has left the browser. */
export type NarratedTake = {
  /** Generated at the start; every send of this take carries it. */
  recordingId: string;
  /** The page where the Recording started. */
  pageUrl: string;
  /** The rrweb events, starting with a full snapshot, gzipped at the stop. */
  events: Blob;
  startedAt: number;
  durationMs: number;
  audio: NarratedAudio[];
  /**
   * The Diagnostic Trail as of now: it goes on taking entries after the stop
   * until the take is sent or erased. `null` with `captureDiagnostics: false`.
   */
  trail: () => DiagnosticTrail | null;
  kept: NarratedKept;
};

/** A narrated Recording in progress, from the microphone grant to the stop. */
export type NarratedCapture = {
  /** Wall-clock milliseconds at the start. */
  startedAt: number;
  /**
   * Whole seconds left before the maximum duration, in the last 15 seconds
   * only; `null` before them.
   */
  timeLeftSeconds: () => number | null;
  /**
   * Ends the Recording and releases the microphone. `null` when the take
   * cannot be prepared for sending.
   */
  stop: () => Promise<NarratedTake | null>;
  /**
   * Ends the Recording, releases the microphone, and erases what the origin
   * held of it.
   */
  discard: () => void;
};

/**
 * How the start ended. `refused` is a microphone the Reviewer denied, now or
 * remembered by the browser; `blocked` is one the site's `Permissions-Policy`
 * denies; `withdrawn` is a server that no longer offers the narrated
 * Recording; `failed` is anything else. Never an exception.
 */
export type NarratedStart =
  | { outcome: "started"; capture: NarratedCapture }
  | { outcome: "refused" }
  | { outcome: "blocked" }
  | { outcome: "withdrawn" }
  | { outcome: "failed" };

export type NarratedStartOptions = {
  /**
   * The config read again on "Start recording", awaited beside the
   * microphone request; `null` when it no longer offers the narrated
   * Recording. Never rejects.
   */
  offer: Promise<{ maxDurationSeconds: number } | null>;
  /**
   * Called once when the Recording fails after its start, the microphone
   * already released and everything dropped.
   */
  onFailure: () => void;
  /**
   * Called once when the Recording reaches its maximum duration or the weight
   * ceiling of the request body. The Recording goes on until `stop`.
   */
  onLimit: () => void;
  /** The page's Ring Buffer; `null` with `captureDiagnostics: false`. */
  diagnostics: Pick<DiagnosticsRecorder, "snapshot" | "subscribe"> | null;
} & NarratedResumeCallbacks;

/**
 * Where the voice is asked for again with no gesture: after a full page load,
 * and on a page restored from the back/forward cache.
 */
export type NarratedReopenOptions = {
  /** Called each time the voice is recorded again on this page. */
  onVoiceResumed: () => void;
  /**
   * Called when the microphone request has not answered after a short
   * delay: the browser is asking the Reviewer again. The page is still
   * recorded; an answer later calls `onVoiceResumed` or `onStoppedByItself`.
   */
  onVoicePaused: () => void;
};

type NarratedResumeCallbacks = NarratedReopenOptions & {
  /**
   * Called once when the Recording cannot go on on this page: the microphone
   * refused or failing, the recorder unable to start, the store unable to
   * take a write. It is stopped at the last instant it captured, the
   * microphone released, and `take` is what was captured, kept on the origin.
   */
  onStoppedByItself: (take: NarratedTake) => void;
};

export type NarratedResumeOptions = Pick<
  NarratedStartOptions,
  "onFailure" | "onLimit" | "diagnostics"
> &
  NarratedResumeCallbacks;

/** What the Widget reads on the page for the Feedback, at "Send". */
export type NarratedFeedbackDetails = Omit<
  NarratedRecordingData,
  | "pageUrl"
  | "durationMs"
  | "formatVersion"
  | "languageHint"
  | "audioSegments"
  | "diagnosticTrail"
>;

export type NarratedSendOptions = {
  client: FeedbackClient;
  reviewerToken: string;
  onProgress?: (fraction: number) => void;
};

/**
 * What the origin holds at mount, as the Widget acts on it. `unsent` is a take
 * the Reviewer stopped and left, read back the same shape as a stopped one,
 * with the note they had typed; `stoppedByItself` when it was not the
 * Reviewer who stopped it but a page load it could not go on after. `resume` is a Recording this tab was making
 * before a full page load: `resume` records this page through `page` and
 * answers with the capture in progress, `null` when it cannot go on.
 */
export type NarratedHeld =
  | { outcome: "nothing" }
  | {
      outcome: "unsent";
      take: NarratedTake;
      note: string;
      stoppedByItself: boolean;
    }
  | {
      /**
       * A take whose send was requested at an earlier load and never
       * confirmed: sent again by itself, whole, with the same identifier.
       */
      outcome: "resumeUpload";
      take: NarratedTake;
      note: string;
    }
  | {
      outcome: "resume";
      resume: (
        page: PageRecording,
        options: NarratedResumeOptions,
      ) => NarratedCapture | null;
    };

export type RecorderModule = {
  startRecording: () => PageRecording;
  /** Requests the microphone, then records the page through `page`. */
  startNarratedRecording: (
    page: PageRecording,
    options: NarratedStartOptions,
  ) => Promise<NarratedStart>;
  /**
   * Sends a take in one request, and erases it from the origin once sent.
   * Never rejects.
   */
  sendNarratedRecording: (
    take: NarratedTake,
    details: NarratedFeedbackDetails,
    options: NarratedSendOptions,
  ) => Promise<NarratedRecordingUploadResult>;
  /**
   * Reads what the origin holds of a narrated Recording, at mount. Never
   * rejects: a store that cannot be read holds `nothing`.
   */
  readHeldNarratedRecording: () => Promise<NarratedHeld>;
};

/**
 * Fetches the recorder file once per page session. Never rejects: a blocked or
 * failed file resolves to `null`, and the Widget keeps working without it.
 */
export type LoadRecorder = () => Promise<RecorderModule | null>;
