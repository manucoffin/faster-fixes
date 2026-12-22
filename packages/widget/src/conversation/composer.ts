import {
  ATTACHMENT_PICKER_ACCEPT,
  REPLY_BODY_MAX_LENGTH,
} from "@fasterfixes/core";
import type { Reply } from "@fasterfixes/core";

import type { AttachmentTray } from "../attachments/contract.js";
import { createAttachmentTray } from "../attachments/tray.js";
import type { ConversationPanelInput } from "./contract.js";
import { canSendReply, createDraftStore } from "./reply-draft.js";

type ComposerInput = Pick<
  ConversationPanelInput,
  | "document"
  | "container"
  | "labels"
  | "sendReply"
  | "uploadAttachment"
  | "createRemoveIcon"
> & {
  onSent: (feedbackId: string, reply: Reply) => void;
};

// Module scope, so the unsent text outlives the panel and a remount of the
// Widget on the same page load.
const drafts = createDraftStore();

/**
 * The reply field pinned at the bottom of the panel. Enter adds a line and
 * never sends; "Send reply" does. The text and the files are kept per
 * Feedback until they are sent, and stay after a failed send. The files are
 * the comment form's tray, presented as tiles.
 */
export function createReplyComposer({
  document,
  container,
  labels,
  sendReply,
  uploadAttachment,
  createRemoveIcon,
  onSent,
}: ComposerInput) {
  const form = document.createElement("form");
  form.className = "composer";
  const field = document.createElement("textarea");
  field.className = "textarea composer-field";
  field.placeholder = labels.replyPlaceholder;
  field.setAttribute("aria-label", labels.replyPlaceholder);
  field.maxLength = REPLY_BODY_MAX_LENGTH;
  field.rows = 2;
  const filesSlot = document.createElement("div");
  filesSlot.className = "composer-files";
  const picker = document.createElement("input");
  picker.type = "file";
  picker.multiple = true;
  picker.accept = ATTACHMENT_PICKER_ACCEPT;
  picker.hidden = true;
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
  form.append(field, filesSlot, picker, failed, actions);

  let feedbackId: string | null = null;
  // One tray per Feedback, kept while the panel lives, so its files survive
  // closing the panel or opening another Feedback.
  const trays = new Map<string, AttachmentTray>();

  function trayOf(id: string) {
    if (!uploadAttachment) return null;
    let tray = trays.get(id);
    if (!tray) {
      const add = document.createElement("button");
      add.type = "button";
      add.className = "attachment-add";
      add.textContent = "+";
      add.setAttribute("aria-label", labels.attachFiles);
      add.title = labels.attachFiles;
      add.addEventListener("click", () => picker.click());
      tray = createAttachmentTray({
        document,
        container,
        labels,
        upload: uploadAttachment,
        createRemoveIcon,
        presentation: "tiles",
        addControl: add,
        onChange: () => {
          if (feedbackId === id) syncButton();
        },
      });
      trays.set(id, tray);
    }
    return tray;
  }

  function syncButton() {
    if (!feedbackId) return;
    const draft = drafts.get(feedbackId);
    const tray = trays.get(feedbackId);
    button.disabled = !canSendReply(draft, {
      count: tray?.count ?? 0,
      busy: tray?.busy ?? false,
    });
  }

  function sync() {
    if (!feedbackId) return;
    const draft = drafts.get(feedbackId);
    field.value = draft.text;
    field.disabled = draft.sending;
    const tray = trayOf(feedbackId);
    tray?.setLocked(draft.sending);
    filesSlot.replaceChildren(...(tray ? [tray.element] : []));
    failed.textContent = draft.failed ? labels.replyFailed : "";
    syncButton();
  }

  function addFiles(files: File[]) {
    if (!feedbackId || files.length === 0) return;
    // Files added while a Reply sends would be cleared with the ones it took.
    if (drafts.get(feedbackId).sending) return;
    trayOf(feedbackId)?.add(files);
  }

  field.addEventListener("input", () => {
    if (!feedbackId) return;
    drafts.update(feedbackId, { text: field.value });
    syncButton();
  });

  picker.addEventListener("change", () => {
    const files = Array.from(picker.files ?? []);
    picker.value = "";
    addFiles(files);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const id = feedbackId;
    if (!id) return;
    const draft = drafts.get(id);
    const tray = trays.get(id);
    if (
      !canSendReply(draft, {
        count: tray?.count ?? 0,
        busy: tray?.busy ?? false,
      })
    ) {
      return;
    }
    const ids = tray?.ids ?? [];
    drafts.update(id, { sending: true, failed: false });
    sync();
    // The disabled controls drop the focus; it comes back to the field so
    // Escape and typing still reach the panel.
    const settle = () => {
      if (feedbackId !== id) return;
      sync();
      field.focus();
    };
    sendReply(id, {
      body: draft.text,
      ...(ids.length > 0 && { attachments: ids }),
    }).then(
      (reply) => {
        drafts.update(id, { text: "", sending: false, failed: false });
        tray?.clear();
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
    /** Whether files can be added, so a drop on the panel is taken. */
    takesFiles: uploadAttachment !== null,
    addFiles,
    show(nextFeedbackId: string) {
      feedbackId = nextFeedbackId;
      sync();
    },
    hide() {
      feedbackId = null;
    },
  };
}
