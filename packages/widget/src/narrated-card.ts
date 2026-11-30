import type { Labels } from "@fasterfixes/core";

import { createActionButton } from "./popover-shell.js";

/** The Widget modes of the narrated Recording flow that show a card. */
export type NarratedCardMode = "narrated-intro" | "narrated-unavailable";

type NarratedCardActions = {
  /** "Cancel" or "Close", and Escape: nothing recorded, no microphone prompt. */
  onClose: () => void;
  onStart: () => void;
  /** Leaves the flow for feedback mode. */
  onCommentInstead: () => void;
};

type CardView = {
  title: string;
  lines: string[];
  actions: HTMLButtonElement[];
  /** Takes the focus when the card opens. */
  focus: HTMLButtonElement;
};

export type NarratedCard = {
  element: HTMLElement;
  /** Shows the card of a narrated mode. */
  show: (mode: NarratedCardMode) => void;
  close: () => void;
};

/** Whole minutes for the card before the start, never below one. */
function toMinutes(seconds: number) {
  return Math.max(1, Math.round(seconds / 60));
}

/**
 * The card beside the toolbar that carries every step of the narrated
 * Recording flow. One element, its content replaced as the mode changes.
 */
export function createNarratedCard(
  document: Document,
  labels: Labels,
  maxDurationSeconds: number,
  { onClose, onStart, onCommentInstead }: NarratedCardActions,
): NarratedCard {
  const card = document.createElement("div");
  card.className = "card";
  card.setAttribute("role", "dialog");
  const titleId = "ff-narrated-card-title";
  card.setAttribute("aria-labelledby", titleId);
  card.hidden = true;
  card.addEventListener("keydown", (event) => {
    if (event.key === "Escape") onClose();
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

  const views: Record<NarratedCardMode, () => CardView> = {
    "narrated-intro": intro,
    "narrated-unavailable": unavailable,
  };

  return {
    element: card,
    show(mode) {
      const view = views[mode]();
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
      card.replaceChildren(title, ...lines, actions);
      card.hidden = false;
      view.focus.focus();
    },
    close() {
      card.hidden = true;
      card.replaceChildren();
    },
  };
}
