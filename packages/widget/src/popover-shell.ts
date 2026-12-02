import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
} from "@floating-ui/dom";

// Matches the `ff-popover-fadeout` animation on `.popover.fading`.
export const POPOVER_FADEOUT_MS = 200;

/**
 * Keeps `floating` under `reference`, flipped and shifted to stay on screen,
 * while the page scrolls and resizes. Returns the function that stops it.
 */
export function anchorBelow(reference: Element, floating: HTMLElement) {
  return autoUpdate(reference, floating, () => {
    void computePosition(reference, floating, {
      strategy: "fixed",
      placement: "bottom",
      // When neither side fits (a reference taller than the viewport), the
      // cross-axis shift pins the popover to the visible edge, over the element.
      middleware: [offset(12), flip(), shift({ padding: 8, crossAxis: true })],
    }).then(({ x, y }) => {
      floating.style.left = `${x}px`;
      floating.style.top = `${y}px`;
    });
  });
}

/**
 * Keeps `floating` beside `reference` on `side`, flipped to the other side and
 * shifted to stay on screen. Returns the function that stops it.
 */
export function anchorBeside(
  reference: Element,
  floating: HTMLElement,
  side: "left" | "right",
) {
  return autoUpdate(reference, floating, () => {
    void computePosition(reference, floating, {
      strategy: "fixed",
      placement: side,
      middleware: [offset(12), flip(), shift({ padding: 8 })],
    }).then(({ x, y }) => {
      floating.style.left = `${x}px`;
      floating.style.top = `${y}px`;
    });
  });
}

export function createActionButton(
  document: Document,
  text: string,
  variant: "primary" | "secondary" | "danger",
) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `action action-${variant}`;
  button.textContent = text;
  return button;
}
