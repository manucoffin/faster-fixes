// What the Widget knows of the recorder file. Types only, so importing them
// never pulls the recorder into the script every visitor downloads.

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
  bytes: Uint8Array;
  /** As `MediaRecorder` reported it, codecs included. */
  contentType: string;
  /** On the Recording's clock: wall-clock milliseconds, as its events. */
  startedAt: number;
  durationMs: number;
};

/** A narrated Recording once stopped: nothing has left the browser. */
export type NarratedTake = {
  /** The rrweb events, starting with a full snapshot. */
  events: unknown[];
  startedAt: number;
  durationMs: number;
  audio: NarratedAudio[];
};

/** A narrated Recording in progress, from the microphone grant to the stop. */
export type NarratedCapture = {
  /** Wall-clock milliseconds at the start. */
  startedAt: number;
  /** Ends the Recording and releases the microphone. */
  stop: () => Promise<NarratedTake>;
  /** Ends the Recording, releases the microphone, and keeps nothing. */
  discard: () => void;
};

/**
 * How the start ended. `refused` is a microphone the Reviewer or the site
 * denied; `failed` is anything else. Never an exception.
 */
export type NarratedStart =
  | { outcome: "started"; capture: NarratedCapture }
  | { outcome: "refused" }
  | { outcome: "failed" };

export type NarratedStartOptions = {
  /**
   * Called once when the Recording fails after its start, the microphone
   * already released and everything dropped.
   */
  onFailure: () => void;
};

export type RecorderModule = {
  startRecording: () => PageRecording;
  /** Requests the microphone, then records the page through `page`. */
  startNarratedRecording: (
    page: PageRecording,
    options: NarratedStartOptions,
  ) => Promise<NarratedStart>;
};

/**
 * Fetches the recorder file once per page session. Never rejects: a blocked or
 * failed file resolves to `null`, and the Widget keeps working without it.
 */
export type LoadRecorder = () => Promise<RecorderModule | null>;
