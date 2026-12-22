import type { FeedbackItem, Labels } from "@fasterfixes/core";

import { isWidgetEvent } from "./annotation.js";
import { canChangeFeedback } from "./feedback-ownership.js";
import { renderAttachmentChips } from "./attachment-chips.js";
import { rowLabel } from "./feedback-list.js";
import { createIcon } from "./icons.js";
import { statusColor } from "./pins.js";
import { createActionButton, POPOVER_FADEOUT_MS } from "./popover-shell.js";

type PinPopoverActions = {
  /**
   * Sends the new comment and the ids of the Attachments removed in the edit;
   * a rejection is shown inline.
   */
  onSave: (
    item: FeedbackItem,
    comment: string,
    removedAttachmentIds: string[],
  ) => Promise<void>;
  /** Sends the delete; a rejection is shown inline. */
  onDelete: (item: FeedbackItem) => Promise<void>;
  /** The popover closed on its own: close control, outside click, Escape, save or delete. */
  onClose: () => void;
};

/** What the popover opens from: a pin, or the list for a Feedback without one. */
export type PopoverAnchor = {
  /** Keeps the popover in place; returns the function that stops it. */
  follow: (popover: HTMLElement) => () => void;
  /** Where focus goes back when the Reviewer closes the popover. */
  returnFocus: () => void;
};

export type PinPopover = {
  open: (item: FeedbackItem, anchor: PopoverAnchor) => void;
  /** Closes with the fade-out and notifies `onClose`. */
  dismiss: () => void;
  /** Follows a reloaded list: refreshes the item, or closes when it is no longer reachable from its anchor. */
  sync: (reachable: readonly FeedbackItem[]) => void;
  /** Closes at once, without notifying. */
  close: () => void;
  readonly itemId: string | null;
  /** Focus is inside the popover, so its own keys (Escape) belong to it. */
  readonly hasFocus: boolean;
};

type PopoverView = "view" | "edit" | "confirm-delete";

/**
 * The popover a pin opens, or a list row for a narrated Recording: the
 * Feedback's comment, Attachments, Reviewer and Status, with edit and a
 * confirmed delete. Editing may remove Attachments, never add one. It
 * shares the comment popover's shell, and closes on an outside click or Escape.
 */
export function createPinPopover(
  document: Document,
  container: ShadowRoot,
  labels: Labels,
  { onSave, onDelete, onClose }: PinPopoverActions,
): PinPopover {
  const popover = document.createElement("div");
  popover.className = "popover";
  popover.setAttribute("part", "popover");
  popover.dataset.ffPinPopover = "";

  const header = document.createElement("div");
  header.className = "popover-header";
  const status = document.createElement("span");
  status.className = "status-dot";
  const reviewer = document.createElement("span");
  reviewer.className = "reviewer";
  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "icon-action";
  closeButton.setAttribute("aria-label", labels.closeButton);
  closeButton.appendChild(createIcon(document, "close", 14));
  const who = document.createElement("div");
  who.className = "popover-meta";
  who.append(status, reviewer);
  header.append(who, closeButton);

  const errorMessage = document.createElement("p");
  errorMessage.className = "error-message";
  errorMessage.setAttribute("role", "alert");

  const viewPane = document.createElement("div");
  const comment = document.createElement("p");
  comment.className = "comment";
  const viewAttachments = document.createElement("ul");
  viewAttachments.className = "attachment-chips attachment-chips-read";
  const viewActions = document.createElement("div");
  viewActions.className = "actions actions-start";
  const editButton = createActionButton(
    document,
    labels.editButton,
    "secondary",
  );
  const deleteButton = createActionButton(
    document,
    labels.deleteButton,
    "secondary",
  );
  deleteButton.classList.add("action-destructive");
  viewActions.append(editButton, deleteButton);
  viewPane.append(comment, viewAttachments, viewActions);

  const editPane = document.createElement("div");
  const textarea = document.createElement("textarea");
  textarea.className = "textarea";
  textarea.setAttribute("part", "textarea");
  textarea.setAttribute("aria-label", labels.textareaPlaceholder);
  const editActions = document.createElement("div");
  editActions.className = "actions";
  const editCancelButton = createActionButton(
    document,
    labels.cancelButton,
    "secondary",
  );
  const saveButton = createActionButton(document, labels.saveButton, "primary");
  editActions.append(editCancelButton, saveButton);
  const editAttachments = document.createElement("ul");
  editAttachments.className = "attachment-chips";
  editPane.append(textarea, editAttachments, editActions);

  const confirmPane = document.createElement("div");
  const confirmText = document.createElement("p");
  confirmText.className = "comment";
  confirmText.textContent = labels.deleteConfirm;
  const confirmActions = document.createElement("div");
  confirmActions.className = "actions actions-start";
  const confirmCancelButton = createActionButton(
    document,
    labels.cancelButton,
    "secondary",
  );
  const confirmDeleteButton = createActionButton(
    document,
    labels.deleteButton,
    "danger",
  );
  confirmActions.append(confirmCancelButton, confirmDeleteButton);
  confirmPane.append(confirmText, confirmActions);

  popover.append(header, errorMessage, viewPane, editPane, confirmPane);

  let item: FeedbackItem | null = null;
  let anchorTo: PopoverAnchor | null = null;
  let view: PopoverView = "view";
  let busy = false;
  let fading = false;
  let error: string | null = null;
  let stopAutoUpdate: (() => void) | null = null;
  let fadeTimer: ReturnType<typeof setTimeout> | null = null;
  let listening: AbortController | null = null;
  // Removed in the edit under way, sent with the comment on save.
  let removedIds: string[] = [];

  function render() {
    if (!item) return;
    status.style.backgroundColor = statusColor(item.status);
    status.dataset.status = item.status;
    reviewer.textContent = item.reviewer.name;
    comment.textContent = rowLabel(item, labels);
    const attachments = item.attachments ?? [];
    renderAttachmentChips(document, viewAttachments, attachments, { labels });
    renderAttachmentChips(
      document,
      editAttachments,
      attachments.filter(({ id }) => !removedIds.includes(id)),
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
    viewActions.hidden = !canChangeFeedback(item);
    editPane.hidden = view !== "edit";
    confirmPane.hidden = view !== "confirm-delete";
    errorMessage.hidden = error === null;
    errorMessage.textContent = error ?? "";
    textarea.disabled = busy;
    editCancelButton.disabled = busy;
    saveButton.disabled =
      busy || (!acceptsEmptyNote() && !textarea.value.trim());
    saveButton.setAttribute("aria-busy", String(busy && view === "edit"));
    confirmCancelButton.disabled = busy;
    confirmDeleteButton.disabled = busy;
    confirmDeleteButton.setAttribute(
      "aria-busy",
      String(busy && view === "confirm-delete"),
    );
  }

  function setView(next: PopoverView) {
    view = next;
    error = null;
    removedIds = [];
    render();
  }

  // A narrated Recording is the subject of its Feedback: its note is optional.
  function acceptsEmptyNote() {
    return Boolean(item?.narratedRecording);
  }

  function anchor() {
    if (anchorTo) stopAutoUpdate = anchorTo.follow(popover);
  }

  function freeze() {
    stopAutoUpdate?.();
    stopAutoUpdate = null;
  }

  function close() {
    freeze();
    listening?.abort();
    listening = null;
    if (fadeTimer !== null) clearTimeout(fadeTimer);
    fadeTimer = null;
    popover.classList.remove("fading");
    popover.remove();
    item = null;
    anchorTo = null;
    busy = false;
    fading = false;
    error = null;
  }

  // Closed by the Reviewer from inside the popover, so focus goes back to its anchor.
  function dismissAndReturnFocus() {
    const returnTo = anchorTo;
    dismiss();
    returnTo?.returnFocus();
  }

  function dismiss() {
    if (!item || fading) return;
    // Frozen where it is: the anchor may move or go away, the fading popover must not.
    freeze();
    listening?.abort();
    listening = null;
    fading = true;
    popover.classList.add("fading");
    fadeTimer = setTimeout(close, POPOVER_FADEOUT_MS);
    onClose();
  }

  async function run(action: (current: FeedbackItem) => Promise<void>) {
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
      if (!stopAutoUpdate) anchor();
      return;
    }
    if (item !== current) return;
    busy = false;
    dismissAndReturnFocus();
  }

  function save() {
    const next = textarea.value.trim();
    if (!next && !acceptsEmptyNote()) return;
    const removed = removedIds;
    void run((current) => onSave(current, next, removed));
  }

  function confirmDelete() {
    // The pin goes away with the Feedback, so the popover stops following it first.
    freeze();
    void run(onDelete);
  }

  closeButton.addEventListener("click", dismissAndReturnFocus);
  editButton.addEventListener("click", () => {
    textarea.value = item?.comment ?? "";
    const placeholder = acceptsEmptyNote()
      ? labels.narratedNotePlaceholder
      : labels.textareaPlaceholder;
    textarea.placeholder = acceptsEmptyNote() ? placeholder : "";
    textarea.setAttribute("aria-label", placeholder);
    setView("edit");
    textarea.focus();
  });
  deleteButton.addEventListener("click", () => {
    setView("confirm-delete");
    confirmCancelButton.focus();
  });
  editCancelButton.addEventListener("click", () => {
    setView("view");
    editButton.focus();
  });
  confirmCancelButton.addEventListener("click", () => {
    setView("view");
    deleteButton.focus();
  });
  saveButton.addEventListener("click", save);
  confirmDeleteButton.addEventListener("click", confirmDelete);
  textarea.addEventListener("input", render);
  popover.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || busy) return;
    dismissAndReturnFocus();
  });

  return {
    open(nextItem, nextAnchor) {
      close();
      item = nextItem;
      anchorTo = nextAnchor;
      setView("view");
      container.appendChild(popover);
      anchor();
      listening = new AbortController();
      document.addEventListener(
        "mousedown",
        (event) => {
          if (!isWidgetEvent(event) && !busy) dismiss();
        },
        { capture: true, signal: listening.signal },
      );
      // Another Reviewer's Feedback has no Edit to land on.
      (canChangeFeedback(nextItem) ? editButton : closeButton).focus();
    },
    dismiss,
    sync(reachable) {
      if (!item || busy || fading) return;
      const current = item;
      const next = reachable.find((candidate) => candidate.id === current.id);
      if (!next) {
        close();
        onClose();
        return;
      }
      item = next;
      render();
    },
    close,
    get itemId() {
      return fading ? null : (item?.id ?? null);
    },
    get hasFocus() {
      return popover.contains(container.activeElement);
    },
  };
}
