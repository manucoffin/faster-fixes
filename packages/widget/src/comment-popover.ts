import { ATTACHMENT_PICKER_ACCEPT } from "@fasterfixes/core";
import type { Labels } from "@fasterfixes/core";

import { formatAttachmentCount } from "./attachment-offer.js";
import type { AttachmentsOffer } from "./attachment-offer.js";
import type { AttachmentTray } from "./attachments/contract.js";
import { createIcon } from "./icons.js";
import { canSubmitComment } from "./visitor-identity.js";
import type { ReviewerIdentity } from "./visitor-identity.js";
import {
  anchorBelow,
  createActionButton,
  POPOVER_FADEOUT_MS,
} from "./popover-shell.js";

type CommentPopoverActions = {
  /**
   * Sends the comment. `uploadAttachments` uploads the files held until
   * Submit and resolves with the ids of every file; it is called once the
   * Reviewer exists. A rejection shows the error state, except a file that
   * failed, whose line shows under the chips with the form kept.
   */
  onSubmit: (
    comment: string,
    uploadAttachments: () => Promise<string[]>,
  ) => Promise<void>;
  /** The popover closed, by cancel, Escape or after a successful submit. */
  onClose: () => void;
};

/** What the form needs to ask a visitor of an Open origin their name. */
export type VisitorNamePrompt = {
  identity: ReviewerIdentity;
  /** Whether other visitors read the Feedback, which the line under the name says. */
  sharedReview: boolean;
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
 * live in a file of their own, loaded the first time it is used. With
 * `visitor`, a required name field shows under the text until the browser has
 * an identity.
 */
export function createCommentPopover(
  document: Document,
  container: ShadowRoot,
  labels: Labels,
  { onSubmit, onClose }: CommentPopoverActions,
  attachments: AttachmentsOffer | null = null,
  visitor: VisitorNamePrompt | null = null,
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

  const nameField = document.createElement("div");
  nameField.className = "visitor-name";
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "textarea visitor-name-input";
  nameInput.setAttribute("part", "name-input");
  nameInput.required = true;
  nameInput.maxLength = 50;
  nameInput.autocomplete = "name";
  nameInput.placeholder = labels.visitorName;
  nameInput.setAttribute("aria-label", labels.visitorName);
  const readersLine = document.createElement("p");
  readersLine.className = "visitor-readers";
  readersLine.id = "ff-visitor-readers";
  readersLine.textContent = visitor?.sharedReview
    ? labels.visibleToEveryone
    : labels.visibleToTeam;
  nameInput.setAttribute("aria-describedby", readersLine.id);
  nameField.append(nameInput, readersLine);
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
          holds: attachments.holds,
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
  // Read at each opening: once the first Feedback created the Reviewer, the
  // next form asks nothing.
  let nameAsked = false;

  function render() {
    textarea.disabled = submitting;
    nameInput.disabled = submitting;
    cancelButton.disabled = submitting;
    clip.disabled = submitting;
    clipCount.textContent = formatAttachmentCount(tray?.count ?? 0);
    // A Feedback never leaves without a file the Reviewer saw uploading; a
    // held file uploads on Submit, so it does not block it.
    submitButton.disabled =
      submitting ||
      !canSubmitComment({
        comment: textarea.value,
        name: nameInput.value,
        nameAsked,
      }) ||
      (tray?.busy ?? false);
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
    if (
      submitting ||
      tray?.busy ||
      !canSubmitComment({ comment, name: nameInput.value, nameAsked })
    ) {
      return;
    }
    submitting = true;
    showError(null);
    render();
    let fileError: unknown = null;
    async function uploadAttachments() {
      try {
        return (await tray?.uploadHeld()) ?? [];
      } catch (error) {
        fileError = error;
        throw error;
      }
    }
    try {
      await onSubmit(comment, uploadAttachments);
    } catch (error) {
      if (!isOpen) return;
      submitting = false;
      render();
      // The tray shows the file's line; text, name and other files stay.
      if (error === fileError) return;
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
  nameInput.addEventListener("input", () => {
    if (visitor) visitor.identity.name = nameInput.value;
    render();
  });
  // Enter in the name field submits, as a one-line field does in a form.
  nameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void submit();
    }
  });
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
      nameAsked = visitor !== null && visitor.identity.token === null;
      if (nameAsked && visitor) {
        nameInput.value = visitor.identity.name;
        formActions.before(nameField);
      } else {
        nameField.remove();
      }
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
