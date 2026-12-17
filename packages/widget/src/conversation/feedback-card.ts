import type { FeedbackItem } from "@fasterfixes/core";

import { rowLabel } from "../feedback-list.js";
import { drawAttachmentTiles } from "./attachment-tiles.js";
import type { TilesInput } from "./attachment-tiles.js";
import { canSaveDescription, escapeFromCard } from "./card-rules.js";
import type { CardView } from "./card-rules.js";
import type { ConversationPanelInput } from "./contract.js";

type CardInput = Pick<
  ConversationPanelInput,
  "labels" | "saveFeedback" | "deleteFeedback" | "renderAttachmentChips"
> & {
  /** The Feedback was deleted from the card: the panel closes. */
  onDeleted: () => void;
  openImage: TilesInput["openImage"];
};

function button(document: Document, text: string, variant: string) {
  const element = document.createElement("button");
  element.type = "button";
  element.className = `action action-${variant}`;
  element.textContent = text;
  return element;
}

/**
 * The card of the Reviewer's own Feedback at the top of the panel, with Edit
 * and Delete under the rules of the Pin popover: an edit may remove
 * Attachments on Save, never add one, and the text may be empty for a
 * narrated Recording only. A deletion is confirmed in the card.
 */
export function createFeedbackCard(
  document: Document,
  {
    labels,
    saveFeedback,
    deleteFeedback,
    renderAttachmentChips,
    onDeleted,
    openImage,
  }: CardInput,
) {
  const card = document.createElement("section");
  card.className = "conversation-card";
  const title = document.createElement("h2");
  title.className = "conversation-card-title";
  title.textContent = labels.conversationTitle;
  const errorMessage = document.createElement("p");
  errorMessage.className = "error-message";
  errorMessage.setAttribute("role", "alert");

  const viewPane = document.createElement("div");
  const description = document.createElement("p");
  description.className = "comment";
  const viewActions = document.createElement("div");
  viewActions.className = "actions actions-start";
  const editButton = button(document, labels.editButton, "secondary");
  const deleteButton = button(document, labels.deleteButton, "secondary");
  deleteButton.classList.add("action-destructive");
  viewActions.append(editButton, deleteButton);
  const viewAttachments = document.createElement("div");
  viewPane.append(description, viewAttachments, viewActions);

  const editPane = document.createElement("div");
  const textarea = document.createElement("textarea");
  textarea.className = "textarea";
  textarea.setAttribute("part", "textarea");
  const editAttachments = document.createElement("ul");
  editAttachments.className = "attachment-chips";
  const editActions = document.createElement("div");
  editActions.className = "actions";
  const editCancelButton = button(document, labels.cancelButton, "secondary");
  const saveButton = button(document, labels.saveButton, "primary");
  editActions.append(editCancelButton, saveButton);
  editPane.append(textarea, editAttachments, editActions);

  const confirmPane = document.createElement("div");
  const confirmText = document.createElement("p");
  confirmText.className = "comment";
  confirmText.textContent = labels.deleteConfirm;
  const confirmActions = document.createElement("div");
  confirmActions.className = "actions actions-start";
  const confirmCancelButton = button(
    document,
    labels.cancelButton,
    "secondary",
  );
  const confirmDeleteButton = button(document, labels.deleteButton, "danger");
  confirmActions.append(confirmCancelButton, confirmDeleteButton);
  confirmPane.append(confirmText, confirmActions);

  card.append(title, errorMessage, viewPane, editPane, confirmPane);

  let item: FeedbackItem | null = null;
  let view: CardView = "view";
  let busy = false;
  let error: string | null = null;
  // Removed in the edit under way, sent with the text on Save.
  let removedIds: string[] = [];

  const narrated = () => Boolean(item?.narratedRecording);

  function render() {
    if (!item) return;
    description.textContent = rowLabel(item, labels);
    const tiles = drawAttachmentTiles(document, item.attachments, {
      labels,
      openImage,
    });
    viewAttachments.replaceChildren(...(tiles ? [tiles] : []));
    renderAttachmentChips(
      document,
      editAttachments,
      (item.attachments ?? []).filter(({ id }) => !removedIds.includes(id)),
      {
        labels,
        onRemove(attachment) {
          if (busy) return;
          removedIds = [...removedIds, attachment.id];
          render();
          textarea.focus();
        },
      },
    );
    viewPane.hidden = view !== "view";
    editPane.hidden = view !== "edit";
    confirmPane.hidden = view !== "confirm-delete";
    errorMessage.hidden = error === null;
    errorMessage.textContent = error ?? "";
    textarea.disabled = busy;
    editCancelButton.disabled = busy;
    saveButton.disabled = !canSaveDescription(textarea.value, narrated(), busy);
    saveButton.setAttribute("aria-busy", String(busy && view === "edit"));
    confirmCancelButton.disabled = busy;
    confirmDeleteButton.disabled = busy;
    confirmDeleteButton.setAttribute(
      "aria-busy",
      String(busy && view === "confirm-delete"),
    );
  }

  function setView(next: CardView) {
    view = next;
    error = null;
    removedIds = [];
    render();
  }

  async function run(
    action: (current: FeedbackItem) => Promise<void>,
    onDone: () => void,
  ) {
    const current = item;
    if (!current || busy) return;
    busy = true;
    error = null;
    render();
    try {
      await action(current);
    } catch (err) {
      if (item !== current) return;
      busy = false;
      error = err instanceof Error ? err.message : labels.errorMessage;
      render();
      return;
    }
    busy = false;
    if (item === current) onDone();
  }

  editButton.addEventListener("click", () => {
    textarea.value = item?.comment ?? "";
    const placeholder = narrated()
      ? labels.narratedNotePlaceholder
      : labels.textareaPlaceholder;
    textarea.placeholder = narrated() ? placeholder : "";
    textarea.setAttribute("aria-label", placeholder);
    setView("edit");
    textarea.focus();
  });
  deleteButton.addEventListener("click", () => {
    setView("confirm-delete");
    confirmCancelButton.focus();
  });
  editCancelButton.addEventListener("click", () => leave());
  confirmCancelButton.addEventListener("click", () => leave());
  textarea.addEventListener("input", render);
  saveButton.addEventListener("click", () => {
    const text = textarea.value.trim();
    if (!canSaveDescription(text, narrated(), busy)) return;
    const removed = removedIds;
    void run(
      (current) => saveFeedback(current, text, removed),
      () => {
        // The card comes back to its reading form with what was saved, ahead of the list read again.
        if (item) {
          item = {
            ...item,
            comment: text,
            attachments: item.attachments?.filter(
              ({ id }) => !removed.includes(id),
            ),
          };
        }
        leave();
      },
    );
  });
  confirmDeleteButton.addEventListener("click", () => {
    void run(deleteFeedback, onDeleted);
  });

  // Back to the reading form, the focus on the control that left it.
  function leave() {
    const from = view;
    setView("view");
    (from === "confirm-delete" ? deleteButton : editButton).focus();
  }

  return {
    element: card,
    /** Shows a Feedback in its reading form. */
    show(next: FeedbackItem) {
      item = next;
      busy = false;
      setView("view");
    },
    /** Follows a reloaded list; an edit under way keeps its text and removals. */
    refresh(next: FeedbackItem) {
      if (busy) return;
      item = next;
      render();
    },
    /** Handles Escape; `false` when it is the panel's to close. */
    escape() {
      const outcome = escapeFromCard(view, busy);
      if (outcome === "leave") leave();
      return outcome !== "close";
    },
    /** A save or a deletion is under way: the panel stays until it settles. */
    get busy() {
      return busy;
    },
    clear() {
      item = null;
      busy = false;
      view = "view";
    },
  };
}
