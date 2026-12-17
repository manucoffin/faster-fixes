import type { Labels } from "@fasterfixes/core";

import { createIcon } from "./icons.js";

export type UnavailableNotice = {
  /** The visible line, placed beside the toolbar. */
  element: HTMLElement;
  /** Announces the line; kept in the tree so the announcement is heard. */
  status: HTMLElement;
  show: () => void;
  hide: () => void;
};

/**
 * The neutral line shown when the Feedback a link names cannot be shown. It
 * gives no reason, and stays until closed or until another surface opens.
 */
export function createUnavailableNotice(
  document: Document,
  labels: Pick<Labels, "feedbackUnavailable" | "closeButton">,
  onClosed: () => void,
): UnavailableNotice {
  const element = document.createElement("div");
  element.className = "notice";
  element.setAttribute("part", "notice");
  element.hidden = true;
  const text = document.createElement("span");
  text.textContent = labels.feedbackUnavailable;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "icon-action";
  close.setAttribute("aria-label", labels.closeButton);
  close.appendChild(createIcon(document, "close", 14));
  element.append(text, close);

  const status = document.createElement("span");
  status.className = "sr-only";
  status.setAttribute("role", "status");

  function hide() {
    element.hidden = true;
    status.textContent = "";
  }

  close.addEventListener("click", () => {
    hide();
    onClosed();
  });

  return {
    element,
    status,
    show() {
      element.hidden = false;
      status.textContent = labels.feedbackUnavailable;
    },
    hide,
  };
}
