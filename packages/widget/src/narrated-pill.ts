import type { Labels } from "@fasterfixes/core";

import { createIcon } from "./icons.js";
import { confirmOnSecondPress } from "./narrated-confirm.js";

export type NarratedPill = {
  element: HTMLElement;
  /** Beside the pill, in the stack: the time left, in the last seconds. */
  timeLeft: HTMLElement;
  /**
   * In the stack and never hidden, so a screen reader hears the Recording
   * start: a live region must exist before its text changes.
   */
  status: HTMLElement;
  /**
   * Shows the pill counting from `startedAt`, wall-clock milliseconds, and
   * the time left whenever `readTimeLeft` gives one. `takeFocus` moves the
   * focus to stop.
   */
  show: (
    startedAt: number,
    readTimeLeft: () => number | null,
    takeFocus: boolean,
  ) => void;
  /**
   * Shows `text` beside the pill for a moment, or until the next notice when
   * `lasting`, and announces it.
   */
  notify: (text: string, lasting?: boolean) => void;
  /** Announces `text` with nothing shown, as a card that opened by itself. */
  announce: (text: string) => void;
  hide: () => void;
};

// Long enough to read a short line beside the pill.
const NOTICE_MS = 4_000;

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

  // Silent until the last seconds, so the limit never distracts before then.
  const timeLeft = document.createElement("div");
  timeLeft.className = "pill-time-left";
  timeLeft.hidden = true;

  const status = document.createElement("span");
  status.className = "sr-only";
  status.setAttribute("role", "status");

  let timer: ReturnType<typeof setInterval> | undefined;
  // The line shown beside the pill until then, unless the time left shows.
  let notice: { text: string; until: number } | null = null;

  return {
    element: pill,
    timeLeft,
    status,
    show(startedAt, readTimeLeft, takeFocus) {
      const render = () => {
        const now = Date.now();
        elapsed.textContent = formatElapsed(now - startedAt);
        const seconds = readTimeLeft();
        if (notice && now >= notice.until) notice = null;
        const line =
          seconds !== null ? labels.narratedTimeLeft(seconds) : notice?.text;
        timeLeft.hidden = line === undefined;
        timeLeft.classList.toggle("is-notice", seconds === null);
        if (line !== undefined) timeLeft.textContent = line;
      };
      render();
      clearInterval(timer);
      timer = setInterval(render, 250);
      pill.hidden = false;
      status.textContent = labels.narratedStatus;
      if (takeFocus) stop.focus();
    },
    announce(text) {
      status.textContent = text;
    },
    notify(text, lasting = false) {
      notice = {
        text,
        until: lasting ? Number.POSITIVE_INFINITY : Date.now() + NOTICE_MS,
      };
      status.textContent = text;
    },
    hide() {
      notice = null;
      clearInterval(timer);
      timer = undefined;
      discardConfirm.reset();
      pill.hidden = true;
      timeLeft.hidden = true;
      status.textContent = "";
    },
  };
}
