import { REPLY_BODY_MAX_LENGTH } from "@fasterfixes/core";

/** The Reply a Reviewer is writing under one Feedback, not sent yet. */
export type ReplyDraft = {
  text: string;
  sending: boolean;
  /** The last send failed; the text stays for another try. */
  failed: boolean;
};

const EMPTY_DRAFT: ReplyDraft = { text: "", sending: false, failed: false };

/** "Send reply" waits for a text the server takes, and for a send under way. */
export function canSendReply({ text, sending }: ReplyDraft) {
  return (
    !sending && text.trim().length > 0 && text.length <= REPLY_BODY_MAX_LENGTH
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
