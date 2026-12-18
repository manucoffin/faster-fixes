import type { Labels } from "@fasterfixes/core";

import type { VisitorNamePrompt } from "./comment-popover.js";
import { confirmOnSecondPress } from "./narrated-confirm.js";
import { createActionButton } from "./popover-shell.js";
import { isVisitorNameValid } from "./visitor-identity.js";
import { createVisitorNameField } from "./visitor-name-field.js";

/** The Widget modes of the narrated Recording flow that show a card. */
export type NarratedCardMode =
  | "narrated-intro"
  | "narrated-prompt"
  | "narrated-ready"
  | "narrated-sending"
  | "narrated-sent"
  | "narrated-send-failed"
  | "narrated-plan-refused"
  | "narrated-microphone-refused"
  | "narrated-unavailable";

type NarratedCardActions = {
  /**
   * "Cancel" or "Close", and Escape: nothing recorded, no microphone prompt.
   * On a take offered at a later load, it stays on the origin.
   */
  onClose: () => void;
  onStart: () => void;
  /** Receives the note as typed, trimmed; also "Retry" after a failed send. */
  onSend: (note: string) => void;
  /** Called as the note changes, so the origin keeps it with the take. */
  onNoteChange: (note: string) => void;
  /** Drops the take, confirmed by a second press. */
  onDiscard: () => void;
  /** Drops the take and returns to the card before the start. */
  onRecordAgain: () => void;
  /** Leaves the flow for feedback mode. */
  onCommentInstead: () => void;
  /** Requests the microphone again after a refusal. */
  onRetryMicrophone: () => void;
};

type CardView = {
  title: string;
  lines: string[];
  /** Placed between the lines and the actions. */
  body?: HTMLElement[];
  actions: HTMLButtonElement[];
  /** Takes the focus when the card opens. */
  focus: HTMLButtonElement | HTMLInputElement;
};

/** The stopped Recording, for the card after the stop. */
export type NarratedCardTake = {
  durationMs: number;
  /**
   * `atLimit`: stopped by itself at the maximum duration or the weight
   * ceiling. `unsent`: stopped and left unsent at an earlier load, offered
   * again with no "Record again". `stoppedOnPageLoad`: it could not go on
   * after a page load, offered as `unsent` is, never recorded over.
   * `sendResumed`: sent at an earlier load and never confirmed, sent again by
   * itself.
   */
  how: "stopped" | "atLimit" | "unsent" | "stoppedOnPageLoad" | "sendResumed";
  /** The note kept with the take, put in the field when the card opens. */
  note?: string;
  /**
   * The failed send was refused by an Open origin, for a limit or because it
   * closed: the card says to come back later.
   */
  refused?: boolean;
};

export type NarratedCard = {
  element: HTMLElement;
  /**
   * Shows the card of a narrated mode. `takeFocus: false` leaves the focus on
   * the page, for a card that opens by itself. Answers with its title and
   * lines as one sentence, to announce as a status.
   */
  show: (
    mode: NarratedCardMode,
    take?: NarratedCardTake,
    takeFocus?: boolean,
  ) => string;
  /** The upload's progress while sending, from 0 to 1. */
  setProgress: (fraction: number) => void;
  close: () => void;
};

// The modes that hold a take, so its note is kept across them.
const TAKE_MODES = new Set<NarratedCardMode>([
  "narrated-ready",
  "narrated-sending",
  "narrated-send-failed",
]);

/**
 * Whether a take was kept from a page load, so it stays on the origin until
 * it is settled: one left unsent, one that could not go on, or one whose send
 * was cut by the load.
 */
export function isHeld(how: NarratedCardTake["how"]) {
  return (
    how === "unsent" || how === "stoppedOnPageLoad" || how === "sendResumed"
  );
}

/** Whole minutes for the card before the start, never below one. */
function toMinutes(seconds: number) {
  return Math.max(1, Math.round(seconds / 60));
}

/**
 * The card beside the toolbar that carries every step of the narrated
 * Recording flow. One element, its content replaced as the mode changes. With
 * `visitor`, the card after the stop asks a required name above "Send" until
 * the browser has an identity.
 */
export function createNarratedCard(
  document: Document,
  labels: Labels,
  maxDurationSeconds: number,
  {
    onClose,
    onStart,
    onSend,
    onNoteChange,
    onDiscard,
    onRecordAgain,
    onCommentInstead,
    onRetryMicrophone,
  }: NarratedCardActions,
  visitor: VisitorNamePrompt | null = null,
): NarratedCard {
  const card = document.createElement("div");
  card.className = "card";
  card.setAttribute("role", "dialog");
  const titleId = "ff-narrated-card-title";
  card.setAttribute("aria-labelledby", titleId);
  card.hidden = true;
  // Holds the focus while every control is disabled, during a send.
  card.tabIndex = -1;
  let shown: NarratedCardMode | null = null;
  // A take offered at a later load can be closed and offered again.
  let closable = false;

  // Kept across the card after the stop and the send, so a failed send keeps
  // what was typed; emptied with the take.
  const note = document.createElement("textarea");
  note.className = "textarea card-note";
  note.placeholder = labels.narratedNotePlaceholder;
  note.setAttribute("aria-label", labels.narratedNotePlaceholder);
  note.rows = 3;
  note.addEventListener("input", () => onNoteChange(note.value.trim()));

  const { element: nameField, input: nameInput } = createVisitorNameField(
    document,
    labels,
    {
      sharedReview: visitor?.sharedReview ?? false,
      id: "ff-narrated-visitor-readers",
    },
  );
  // The "Send" of the card shown, which waits for a valid name.
  let sendButton: HTMLButtonElement | null = null;
  function nameMissing() {
    return isNameAsked() && !isVisitorNameValid(nameInput.value);
  }
  // Read at each card: once the first Feedback created the Reviewer, the next
  // asks nothing.
  function isNameAsked() {
    return visitor !== null && visitor.identity.token === null;
  }
  nameInput.addEventListener("input", () => {
    if (visitor) visitor.identity.name = nameInput.value;
    if (sendButton) sendButton.disabled = nameMissing();
  });
  // Enter in the name field sends, as a one-line field does in a form.
  nameInput.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (sendButton && !sendButton.disabled) sendButton.click();
  });

  // Rebuilt in place as the upload goes, so the focus never moves.
  const progress = document.createElement("div");
  progress.className = "card-progress";
  progress.setAttribute("role", "progressbar");
  progress.setAttribute("aria-valuemin", "0");
  progress.setAttribute("aria-valuemax", "100");
  const progressFill = document.createElement("div");
  progressFill.className = "card-progress-fill";
  progress.append(progressFill);
  const progressText = document.createElement("p");
  progressText.className = "card-text card-progress-text";
  progressText.setAttribute("aria-live", "polite");

  function setProgress(fraction: number) {
    const percent = Math.min(100, Math.max(0, Math.round(fraction * 100)));
    progress.setAttribute("aria-valuenow", String(percent));
    progressFill.style.width = `${percent}%`;
    const text = labels.narratedSending(percent);
    progress.setAttribute("aria-label", text);
    progressText.textContent = text;
  }
  card.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    // A take is only dropped by "Discard", asked twice, never by a stray key;
    // a send in flight is not abandoned from the keyboard either.
    if (shown && TAKE_MODES.has(shown) && !closable) return;
    onClose();
  });

  function button(
    text: string,
    variant: "primary" | "secondary",
    onClick: () => void,
  ) {
    const control = createActionButton(document, text, variant);
    control.addEventListener("click", onClick);
    return control;
  }

  function intro(): CardView {
    const start = button(labels.narratedStartButton, "primary", onStart);
    return {
      title: labels.narratedStart,
      lines: [
        labels.narratedConsent,
        labels.narratedLimits(toMinutes(maxDurationSeconds)),
      ],
      actions: [button(labels.cancelButton, "secondary", onClose), start],
      focus: start,
    };
  }

  // While the browser's own prompt is open; "Cancel" releases the microphone
  // the moment it is granted.
  function prompt(): CardView {
    const cancel = button(labels.cancelButton, "secondary", onClose);
    return {
      title: labels.narratedMicrophonePromptTitle,
      lines: [labels.narratedMicrophonePrompt],
      actions: [cancel],
      focus: cancel,
    };
  }

  // "Discard" asked twice: once dropped, a take cannot be had back.
  function discardButton() {
    const discard = createActionButton(
      document,
      labels.narratedDiscardButton,
      "secondary",
    );
    // Rebuilt with the card, so the question never outlives it.
    confirmOnSecondPress(discard, {
      ask: () => (discard.textContent = labels.narratedDiscardConfirm),
      revert: () => (discard.textContent = labels.narratedDiscardButton),
      onConfirm: onDiscard,
    });
    return discard;
  }

  // While sending, the same card with its controls disabled, so no second
  // send can start.
  function ready(
    { durationMs, how }: NarratedCardTake,
    sending = false,
  ): CardView {
    const discard = discardButton();
    const held = isHeld(how);
    const send = button(
      how === "stoppedOnPageLoad"
        ? labels.narratedSendCapturedButton
        : labels.narratedSendButton,
      "primary",
      () => onSend(note.value.trim()),
    );
    // A take kept from a page load is settled, never recorded over; it can be
    // closed and is offered again at the next load.
    const actions = held
      ? [button(labels.closeButton, "secondary", onClose), discard, send]
      : [
          discard,
          button(labels.narratedRecordAgain, "secondary", onRecordAgain),
          send,
        ];
    for (const control of actions) {
      control.disabled = sending;
    }
    note.disabled = sending;
    const nameAsked = isNameAsked();
    // The name typed in the comment form, or at an earlier card, is kept.
    if (nameAsked && visitor) nameInput.value = visitor.identity.name;
    nameInput.disabled = sending;
    send.disabled = sending || nameMissing();
    sendButton = send;
    const body = nameAsked ? [note, nameField] : [note];
    // Focus goes where the next step is: the name while it is missing.
    const focus = nameAsked && nameMissing() ? nameInput : send;
    const title = {
      stopped: labels.narratedReadyTitle,
      atLimit: labels.narratedStoppedTitle,
      unsent: labels.narratedUnsentTitle,
      stoppedOnPageLoad: labels.narratedStoppedTitle,
      sendResumed: labels.narratedReadyTitle,
    }[how];
    const lines = [labels.narratedDuration(Math.round(durationMs / 1_000))];
    if (how === "atLimit") lines.unshift(labels.narratedStoppedAtLimit);
    if (how === "stoppedOnPageLoad") {
      lines.unshift(labels.narratedStoppedOnPageLoad);
    }
    if (!sending) {
      return { title, lines, body, actions, focus };
    }
    setProgress(0);
    const keepOpen = document.createElement("p");
    keepOpen.className = "card-text";
    keepOpen.textContent = labels.narratedKeepPageOpen;
    return {
      title,
      lines,
      body: [...body, progress, progressText, keepOpen],
      actions,
      focus,
    };
  }

  function sent(): CardView {
    const close = button(labels.closeButton, "secondary", onClose);
    return {
      title: labels.narratedSent,
      lines: [],
      actions: [close],
      focus: close,
    };
  }

  // The take stays on the origin; the note, kept but not shown, goes with
  // the retry. No automatic retry: the Reviewer decides.
  function sendFailed({ refused }: NarratedCardTake): CardView {
    const retry = button(labels.retryButton, "primary", () =>
      onSend(note.value.trim()),
    );
    return {
      title: labels.narratedSendFailedTitle,
      lines: refused
        ? [labels.openFeedbackRefused, labels.narratedKeptLocally]
        : [labels.narratedKeptLocally],
      actions: [discardButton(), retry],
      focus: retry,
    };
  }

  // Final: the take is already erased, so "Discard" only closes the card.
  function planRefused(): CardView {
    const discard = button(labels.narratedDiscardButton, "primary", onClose);
    return {
      title: labels.narratedSendFailedTitle,
      lines: [labels.narratedPlanRefused],
      actions: [discard],
      focus: discard,
    };
  }

  // Nothing was recorded; "Retry" asks the browser again, which answers at
  // once with the remembered refusal until the Reviewer allows it.
  function microphoneRefused(): CardView {
    const retry = button(labels.retryButton, "primary", onRetryMicrophone);
    return {
      title: labels.narratedMicrophoneRefusedTitle,
      lines: [labels.narratedMicrophoneRefused],
      actions: [
        button(labels.closeButton, "secondary", onClose),
        button(labels.narratedCommentInstead, "secondary", onCommentInstead),
        retry,
      ],
      focus: retry,
    };
  }

  function unavailable(): CardView {
    const commentInstead = button(
      labels.narratedCommentInstead,
      "primary",
      onCommentInstead,
    );
    return {
      title: labels.narratedUnavailableTitle,
      lines: [labels.narratedUnavailable],
      actions: [
        button(labels.closeButton, "secondary", onClose),
        commentInstead,
      ],
      focus: commentInstead,
    };
  }

  const views: Record<NarratedCardMode, (take: NarratedCardTake) => CardView> =
    {
      "narrated-intro": intro,
      "narrated-prompt": prompt,
      "narrated-ready": (take) => ready(take),
      "narrated-sending": (take) => ready(take, true),
      "narrated-sent": sent,
      "narrated-send-failed": sendFailed,
      "narrated-plan-refused": planRefused,
      "narrated-microphone-refused": microphoneRefused,
      "narrated-unavailable": unavailable,
    };

  return {
    element: card,
    show(mode, take = { durationMs: 0, how: "stopped" }, takeFocus = true) {
      // A new take starts with an empty note.
      if (!TAKE_MODES.has(mode)) note.value = "";
      if (take.note !== undefined) note.value = take.note;
      shown = mode;
      closable = mode === "narrated-ready" && isHeld(take.how);
      const view = views[mode](take);
      const title = document.createElement("p");
      title.className = "card-title";
      title.id = titleId;
      title.textContent = view.title;
      const lines = view.lines.map((line) => {
        const paragraph = document.createElement("p");
        paragraph.className = "card-text";
        paragraph.textContent = line;
        return paragraph;
      });
      const actions = document.createElement("div");
      actions.className = "actions";
      actions.append(...view.actions);
      // Only "Send" waits for the name; it is rebuilt with every card.
      if (mode !== "narrated-ready") sendButton = null;
      card.replaceChildren(title, ...lines, ...(view.body ?? []), actions);
      card.hidden = false;
      if (takeFocus) {
        if (view.focus.disabled) card.focus();
        else view.focus.focus();
      }
      return [view.title, ...view.lines]
        .map((line) => (/[.?]$/.test(line) ? line : `${line}.`))
        .join(" ");
    },
    setProgress,
    close() {
      note.value = "";
      shown = null;
      card.hidden = true;
      card.replaceChildren();
    },
  };
}
