// What the Widget knows of the conversation file. Types only, so importing
// them never pulls the panel into the script every visitor downloads.
import type {
  CreateReplyData,
  FeedbackItem,
  Labels,
  Reply,
  WidgetPosition,
} from "@fasterfixes/core";

import type { renderAttachmentChips } from "../attachment-chips.js";
import type { AttachmentTrayInput } from "../attachments/contract.js";

export type ConversationPanelInput = {
  document: Document;
  /** Holds the panel and receives its own stylesheet. */
  container: ShadowRoot;
  labels: Labels;
  position: WidgetPosition;
  /** The toolbar the panel docks against, never covering it. */
  toolbar: HTMLElement;
  /**
   * Draws the close icon. Lent by the script, which holds the icons, so this
   * file does not carry them a second time.
   */
  createCloseIcon: () => SVGSVGElement;
  /** Reads the Feedback's Replies, oldest first, through the Reviewer's token. */
  loadReplies: (feedbackId: string) => Promise<readonly Reply[]>;
  /** Posts a Reply under the Feedback; resolves with the Reply the server stored. */
  sendReply: (feedbackId: string, reply: CreateReplyData) => Promise<Reply>;
  /**
   * Uploads one file of a Reply, through the comment form's route. `null`
   * when the server does not offer Attachments: no "+" tile and no drop.
   */
  uploadAttachment: AttachmentTrayInput["upload"] | null;
  /** Draws a tile's remove icon. Lent by the script, which holds the icons. */
  createRemoveIcon: () => SVGSVGElement;
  /**
   * Saves the edit of the Description; a rejection is shown in the card.
   * Shared with the Pin popover, so both follow the same rules.
   */
  saveFeedback: (
    item: FeedbackItem,
    comment: string,
    removedAttachmentIds: string[],
  ) => Promise<void>;
  /** Deletes the Feedback; a rejection is shown in the card. */
  deleteFeedback: (item: FeedbackItem) => Promise<void>;
  /** Draws the removable Attachments of the edit. Lent by the script, which holds them. */
  renderAttachmentChips: typeof renderAttachmentChips;
  /** The Reviewer closed the panel: its close control, Escape, or the deletion. */
  onClose: () => void;
  /** The panel closed because the list read again no longer has its Feedback. */
  onGone: () => void;
};

/** The panel docked on the Widget's side for the Reviewer's own Feedback. */
export type ConversationPanel = {
  /** Shows the Feedback; `returnFocus` runs when the Reviewer closes it. */
  open: (item: FeedbackItem, returnFocus: () => void) => void;
  /** Closes as the Reviewer would: focus goes back, `onClose` is notified. */
  dismiss: () => void;
  /** Follows a reloaded list: refreshes the Feedback, or closes when it is gone. */
  sync: (items: readonly FeedbackItem[]) => void;
  /** Closes at once, without notifying. */
  close: () => void;
  readonly itemId: string | null;
  /** Focus is inside the panel, so its own keys (Escape) belong to it. */
  readonly hasFocus: boolean;
};

export type ConversationModule = {
  createConversationPanel: (input: ConversationPanelInput) => ConversationPanel;
};

/**
 * Fetches the conversation file once per page session. Never rejects: a
 * blocked or failed file resolves to `null`.
 */
export type LoadConversation = () => Promise<ConversationModule | null>;
