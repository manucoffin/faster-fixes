import { REPLY_BODY_MAX_LENGTH } from "@fasterfixes/core";

/** The Reply a Reviewer is writing under one Feedback, not sent yet. */
export type ReplyDraft = {
  text: string;
  sending: boolean;
  /** The last send failed; the text stays for another try. */
  failed: boolean;
};

const EMPTY_DRAFT: ReplyDraft = { text: "", sending: false, failed: false };

/** The files picked for the Reply, as the tray counts them. */
export type ReplyFiles = {
  count: number;
  /** A file is still being resized or uploading. */
  busy: boolean;
};

const NO_FILES: ReplyFiles = { count: 0, busy: false };

/**
 * "Send reply" waits for a text or a file, for a text the server takes, for
 * every file to be stored, and for a send under way.
 */
export function canSendReply(
  { text, sending }: ReplyDraft,
  { count, busy }: ReplyFiles = NO_FILES,
) {
  return (
    !sending &&
    !busy &&
    (text.trim().length > 0 || count > 0) &&
    text.length <= REPLY_BODY_MAX_LENGTH
  );
}

/**
 * The unsent Replies per Feedback, in memory until each is sent or the page
 * unloads: closing the panel or opening another Feedback loses nothing.
 */
export function createDraftStore() {
  const drafts = new Map<string, ReplyDraft>();
  return {
    get(feedbackId: string) {
      return drafts.get(feedbackId) ?? EMPTY_DRAFT;
    },
    update(feedbackId: string, change: Partial<ReplyDraft>) {
      const next = { ...(drafts.get(feedbackId) ?? EMPTY_DRAFT), ...change };
      if (next.text === "" && !next.sending && !next.failed) {
        drafts.delete(feedbackId);
      } else {
        drafts.set(feedbackId, next);
      }
      return next;
    },
  };
}
