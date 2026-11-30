import type { Labels } from "@fasterfixes/core";

import { createIcon } from "./icons.js";
import { confirmOnSecondPress } from "./narrated-confirm.js";

export type NarratedPill = {
  element: HTMLElement;
  /** Shows the pill counting from `startedAt`, wall-clock milliseconds. */
  show: (startedAt: number) => void;
  hide: () => void;
};

/** Elapsed time as the pill shows it: `0:07`, `1:42`. */
export function formatElapsed(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1_000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * The vertical pill that stands in the toolbar's place while a narrated
 * Recording runs: a pulsing dot, the elapsed time, stop and discard.
 */
export function createNarratedPill(
  document: Document,
  labels: Labels,
  { onStop, onDiscard }: { onStop: () => void; onDiscard: () => void },
): NarratedPill {
  const pill = document.createElement("div");
  pill.className = "pill";
  pill.setAttribute("role", "group");
  pill.setAttribute("aria-label", labels.narratedStatus);
  pill.hidden = true;

  const dot = document.createElement("span");
  dot.className = "pill-dot";
  dot.setAttribute("aria-hidden", "true");

  // Read on demand, never announced each second.
  const elapsed = document.createElement("span");
  elapsed.className = "pill-time";

  const stop = document.createElement("button");
  stop.type = "button";
  stop.className = "control pill-stop";
  stop.setAttribute("aria-label", labels.narratedStop);
  stop.append(createIcon(document, "stop", 14, { filled: true }));
  stop.addEventListener("click", onStop);

  const discard = document.createElement("button");
  discard.type = "button";
  discard.className = "control pill-discard";
  function showDiscardIcon() {
    discard.setAttribute("aria-label", labels.narratedDiscard);
    discard.replaceChildren(createIcon(document, "close", 14));
  }
  showDiscardIcon();
  const discardConfirm = confirmOnSecondPress(discard, {
    ask() {
      discard.setAttribute("aria-label", labels.narratedDiscardConfirm);
      discard.textContent = labels.narratedDiscardConfirm;
    },
    revert: showDiscardIcon,
    onConfirm: onDiscard,
  });

  pill.append(dot, elapsed, stop, discard);

  let timer: ReturnType<typeof setInterval> | undefined;

  return {
    element: pill,
    show(startedAt) {
      const render = () => {
        elapsed.textContent = formatElapsed(Date.now() - startedAt);
      };
      render();
      clearInterval(timer);
      timer = setInterval(render, 250);
      pill.hidden = false;
      stop.focus();
    },
    hide() {
      clearInterval(timer);
      timer = undefined;
      discardConfirm.reset();
      pill.hidden = true;
    },
  };
}
