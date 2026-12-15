import { ATTACHMENT_PICKER_ACCEPT } from "@fasterfixes/core";
import type { Labels } from "@fasterfixes/core";

import { formatAttachmentCount } from "./attachment-offer.js";
import type { AttachmentsOffer } from "./attachment-offer.js";
import type { AttachmentTray } from "./attachments/contract.js";
import { createIcon } from "./icons.js";
import {
  anchorBelow,
  createActionButton,
  POPOVER_FADEOUT_MS,
} from "./popover-shell.js";

type CommentPopoverActions = {
  /**
   * Sends the comment with the ids of the uploaded Attachments; a rejection
   * shows the error state.
   */
  onSubmit: (comment: string, attachmentIds: string[]) => Promise<void>;
  /** The popover closed, by cancel, Escape or after a successful submit. */
  onClose: () => void;
};

export type CommentPopover = {
  open: (reference: Element) => void;
  /** States that a Recording of this length leaves with the Feedback. */
  showRecordingIncluded: (durationMs: number) => void;
  close: () => void;
};

/**
 * The comment form anchored under the selected element. It stays anchored on
 * scroll and resize, and owns its submitting, error and fade-out states. With
 * `attachments`, a paperclip opens the picker; the chips and their uploads
 * live in a file of their own, loaded the first time it is used.
 */
export function createCommentPopover(
  document: Document,
  container: ShadowRoot,
  labels: Labels,
  { onSubmit, onClose }: CommentPopoverActions,
  attachments: AttachmentsOffer | null = null,
): CommentPopover {
  const popover = document.createElement("div");
  popover.className = "popover";
  popover.setAttribute("part", "popover");

  const form = document.createElement("div");
  const textarea = document.createElement("textarea");
  textarea.className = "textarea";
  textarea.setAttribute("part", "textarea");
  textarea.placeholder = labels.textareaPlaceholder;
  textarea.setAttribute("aria-label", labels.textareaPlaceholder);
  // Muted text only: present while a Recording will be attached, absent otherwise.
  const recordingLine = document.createElement("p");
  recordingLine.className = "recording-included";
  const formActions = document.createElement("div");
  formActions.className = "actions";
  const cancelButton = createActionButton(
    document,
    labels.cancelButton,
    "secondary",
  );
  const submitButton = createActionButton(
    document,
    labels.submitButton,
    "primary",
  );
  formActions.append(cancelButton, submitButton);
  form.append(textarea, formActions);

  let tray: AttachmentTray | null = null;
  let trayLoading: Promise<AttachmentTray | null> | null = null;
  // Shown when the Attachments file could not be loaded, so a pick is never
  // silently lost.
  const loadFailedLine = document.createElement("p");
  loadFailedLine.className = "error-message";
  const picker = document.createElement("input");
  picker.type = "file";
  picker.multiple = true;
  picker.accept = ATTACHMENT_PICKER_ACCEPT;
  picker.hidden = true;
  const clip = document.createElement("button");
  clip.type = "button";
  clip.className = "attach";
  clip.setAttribute("aria-label", labels.attachFiles);
  clip.title = labels.attachFiles;
  const clipCount = document.createElement("span");
  clip.append(createIcon(document, "paperclip", 14), clipCount);
  if (attachments) formActions.prepend(picker, clip);

  function loadTray() {
    if (!attachments) return Promise.resolve(null);
    trayLoading ??= attachments.load().then((module) => {
      tray =
        module?.createAttachmentTray({
          document,
          container,
          labels,
          upload: attachments.upload,
          createRemoveIcon: () => createIcon(document, "close", 12),
          onChange: render,
        }) ?? null;
      return tray;
    });
    return trayLoading;
  }

  async function addPicked(files: File[]) {
    const loaded = await loadTray();
    const last = files[files.length - 1];
    if (!isOpen || !last) return;
    if (!loaded) {
      loadFailedLine.textContent = labels.attachmentFailed(last.name);
      textarea.after(loadFailedLine);
      return;
    }
    if (!loaded.element.isConnected) textarea.after(loaded.element);
    loaded.add(files);
  }

  const errorState = document.createElement("div");
  errorState.setAttribute("role", "alert");
  const errorMessage = document.createElement("p");
  errorMessage.className = "error-message";
  const errorActions = document.createElement("div");
  errorActions.className = "actions actions-start";
  const retryButton = createActionButton(
    document,
    labels.retryButton,
    "primary",
  );
  const errorCancelButton = createActionButton(
    document,
    labels.cancelButton,
    "secondary",
  );
  errorActions.append(retryButton, errorCancelButton);
  errorState.append(errorMessage, errorActions);

  popover.append(form, errorState);

  let stopAutoUpdate: (() => void) | null = null;
  let fadeTimer: ReturnType<typeof setTimeout> | null = null;
  let submitting = false;
  let isOpen = false;

  function render() {
    const empty = textarea.value.trim() === "";
    textarea.disabled = submitting;
    cancelButton.disabled = submitting;
    clip.disabled = submitting;
    clipCount.textContent = formatAttachmentCount(tray?.count ?? 0);
    // A Feedback never leaves without a file the Reviewer saw uploading.
    submitButton.disabled = submitting || empty || (tray?.busy ?? false);
    submitButton.setAttribute("aria-busy", String(submitting));
  }

  function showError(message: string | null) {
    form.hidden = message !== null;
    errorState.hidden = message === null;
    errorMessage.textContent = message ?? "";
  }

  function teardown() {
    stopAutoUpdate?.();
    stopAutoUpdate = null;
    if (fadeTimer !== null) clearTimeout(fadeTimer);
    fadeTimer = null;
    popover.remove();
    popover.classList.remove("fading");
    isOpen = false;
    submitting = false;
    tray?.clear();
    loadFailedLine.remove();
  }

  function cancel() {
    if (!isOpen) return;
    teardown();
    onClose();
  }

  async function submit() {
    const comment = textarea.value.trim();
    if (!comment || submitting || tray?.busy) return;
    submitting = true;
    showError(null);
    render();
    try {
      await onSubmit(comment, tray?.ids ?? []);
    } catch (error) {
      if (!isOpen) return;
      submitting = false;
      render();
      showError(error instanceof Error ? error.message : labels.errorMessage);
      retryButton.focus();
      return;
    }
    if (!isOpen) return;
    // Frozen where it is: the element may move, the fading popover must not.
    stopAutoUpdate?.();
    stopAutoUpdate = null;
    popover.classList.add("fading");
    fadeTimer = setTimeout(cancel, POPOVER_FADEOUT_MS);
  }

  textarea.addEventListener("input", render);
  cancelButton.addEventListener("click", cancel);
  errorCancelButton.addEventListener("click", cancel);
  submitButton.addEventListener("click", () => void submit());
  retryButton.addEventListener("click", () => void submit());
  clip.addEventListener("click", () => {
    // Opened within the click: once the file has loaded, the gesture that
    // lets a page open the picker may have expired.
    picker.click();
    void loadTray();
  });
  picker.addEventListener("change", () => {
    const files = Array.from(picker.files ?? []);
    picker.value = "";
    loadFailedLine.remove();
    void addPicked(files);
  });
  popover.addEventListener("keydown", (event) => {
    if (event.key === "Escape") cancel();
  });

  return {
    open(reference) {
      teardown();
      isOpen = true;
      textarea.value = "";
      recordingLine.remove();
      showError(null);
      render();
      container.appendChild(popover);
      stopAutoUpdate = anchorBelow(reference, popover);
      textarea.focus();
    },
    showRecordingIncluded(durationMs) {
      if (!isOpen) return;
      const seconds = Math.max(1, Math.round(durationMs / 1000));
      recordingLine.textContent = labels.recordingIncluded(seconds);
      formActions.before(recordingLine);
    },
    close: teardown,
  };
}
