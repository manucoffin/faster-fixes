import { REPLY_BODY_MAX_LENGTH } from "@fasterfixes/core";
import type { Labels, Reply } from "@fasterfixes/core";

import type { ConversationPanelInput } from "./contract.js";
import { canSendReply, createDraftStore } from "./reply-draft.js";

type ComposerLabels = Pick<
  Labels,
  "replyPlaceholder" | "sendReply" | "replyFailed"
>;

// Module scope, so the unsent text outlives the panel and a remount of the
// Widget on the same page load.
const drafts = createDraftStore();

/**
 * The reply field pinned at the bottom of the panel. Enter adds a line and
 * never sends; "Send reply" does. The text is kept per Feedback until it is
 * sent, and stays after a failed send.
 */
export function createReplyComposer(
  document: Document,
  labels: ComposerLabels,
  sendReply: ConversationPanelInput["sendReply"],
  onSent: (feedbackId: string, reply: Reply) => void,
) {
  const form = document.createElement("form");
  form.className = "composer";
  const field = document.createElement("textarea");
  field.className = "textarea composer-field";
  field.placeholder = labels.replyPlaceholder;
  field.setAttribute("aria-label", labels.replyPlaceholder);
  field.maxLength = REPLY_BODY_MAX_LENGTH;
  field.rows = 2;
  const failed = document.createElement("p");
  failed.className = "composer-failed";
  failed.setAttribute("role", "status");
  const actions = document.createElement("div");
  actions.className = "actions";
  const button = document.createElement("button");
  button.type = "submit";
  button.className = "action action-primary";
  button.textContent = labels.sendReply;
  actions.append(button);
  form.append(field, failed, actions);

  let feedbackId: string | null = null;

  function sync() {
    if (!feedbackId) return;
    const draft = drafts.get(feedbackId);
    field.value = draft.text;
    field.disabled = draft.sending;
    button.disabled = !canSendReply(draft);
    failed.textContent = draft.failed ? labels.replyFailed : "";
  }

  field.addEventListener("input", () => {
    if (!feedbackId) return;
    const draft = drafts.update(feedbackId, { text: field.value });
    button.disabled = !canSendReply(draft);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const id = feedbackId;
    if (!id) return;
    const draft = drafts.get(id);
    if (!canSendReply(draft)) return;
    drafts.update(id, { sending: true, failed: false });
    sync();
    // The disabled controls drop the focus; it comes back to the field so
    // Escape and typing still reach the panel.
    const settle = () => {
      if (feedbackId !== id) return;
      sync();
      field.focus();
    };
    sendReply(id, draft.text).then(
      (reply) => {
        drafts.update(id, { text: "", sending: false, failed: false });
        settle();
        onSent(id, reply);
      },
      () => {
        drafts.update(id, { sending: false, failed: true });
        settle();
      },
    );
  });

  return {
    element: form,
    show(nextFeedbackId: string) {
      feedbackId = nextFeedbackId;
      sync();
    },
    hide() {
      feedbackId = null;
    },
  };
}
