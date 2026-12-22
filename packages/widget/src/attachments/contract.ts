// What the Widget knows of the Attachments file. Types only, so importing them
// never pulls the picker's rules and the chips into the script every visitor
// downloads.
import type {
  AttachmentUpload,
  FeedbackAttachment,
  Labels,
} from "@fasterfixes/core";

export type AttachmentTrayInput = {
  document: Document;
  /** Receives the tray's own stylesheet. */
  container: ShadowRoot;
  labels: Labels;
  /** Sends one file; rejects when the server refused or could not store it. */
  upload: (upload: AttachmentUpload) => Promise<FeedbackAttachment>;
  /**
   * Draws a chip's remove icon. Lent by the script, which holds the icons, so
   * this file does not carry them all a second time.
   */
  createRemoveIcon: () => SVGSVGElement;
  /**
   * Whether a pick is held until Submit rather than uploaded at once, read at
   * each pick. Defaults to never.
   */
  holds?: () => boolean;
  /** Called whenever the count, the uploads or the line under the chips change. */
  onChange: () => void;
  /**
   * `chips` for the comment form; `tiles` for the panel's reply field, whose
   * files show as tiles of 64 px. Defaults to `chips`.
   */
  presentation?: "chips" | "tiles";
  /**
   * The "+" tile, drawn after the tiles until the limit is reached. Each tray
   * takes its own, since a control sits in one place only.
   */
  addControl?: HTMLElement;
};

/** The chips of the comment form and the uploads behind them. */
export type AttachmentTray = {
  /** The chips and the line under them, placed under the text by the form. */
  element: HTMLElement;
  /** Adds a pick: each accepted file is uploaded at once, or held. */
  add: (files: File[]) => void;
  /**
   * Uploads the held files in their order and resolves with the ids of every
   * chip. A file that fails is removed with its line, and the call rejects.
   */
  uploadHeld: () => Promise<string[]>;
  /** Chips shown, uploading or uploaded. */
  readonly count: number;
  /** Whether a chip is still being resized or uploading; a held one is not. */
  readonly busy: boolean;
  /** The ids of the uploaded chips, in their order. */
  readonly ids: string[];
  /**
   * Disables the remove controls and the "+" tile until unlocked, for an owner
   * whose request already took the ids.
   */
  setLocked: (locked: boolean) => void;
  /** Drops every chip and the line; an upload still running is ignored. */
  clear: () => void;
};

export type AttachmentsModule = {
  createAttachmentTray: (input: AttachmentTrayInput) => AttachmentTray;
};

/**
 * Fetches the Attachments file once per page session. Never rejects: a
 * blocked or failed file resolves to `null`.
 */
export type LoadAttachments = () => Promise<AttachmentsModule | null>;
