import { readUrlParam, URL_PARAM_FEEDBACK } from "@fasterfixes/core";
import type { FeedbackItem } from "@fasterfixes/core";

import { opensPanel } from "./feedback-ownership.js";
import { stripUrlParams } from "./navigation.js";

// Module state, so a second `init` on the same page load (a framework's
// development double mount) still finds the Feedback the URL named.
let held: string | null = null;

/**
 * Reads the Feedback named by the "Open on the site" link and removes it from
 * the URL at once, so it never reaches a created item's page URL. The Reviewer
 * token is left for `resolveReviewerToken` to read.
 */
export function captureLinkedFeedback() {
  const id = readUrlParam(window.location.href, URL_PARAM_FEEDBACK);
  // An empty value names nothing, and the second `init` finds no parameter.
  if (id) held = id;
  stripUrlParams(URL_PARAM_FEEDBACK);
}

/** The linked Feedback id, given once to the Widget that has loaded its list. */
export function takeLinkedFeedback() {
  const id = held;
  held = null;
  return id;
}

/** Whether the URL named a Feedback not yet opened, to fetch the panel's file early. */
export function hasLinkedFeedback() {
  return held !== null;
}

/**
 * What the linked Feedback opens once the list is loaded. Never another page:
 * a site that redirects would loop.
 */
export type LinkedSurface =
  // The panel, the Pin marked when there is one.
  | "panel"
  // The popover at the Pin, the page scrolled to it.
  | "pin-popover"
  // The list, with the popover beside it.
  | "list-popover"
  // The neutral line: deleted, or hidden from this Reviewer.
  | "unavailable";

export function decideLinkedSurface(
  item: Pick<FeedbackItem, "own"> | undefined,
  { panelOffered, hasPin }: { panelOffered: boolean; hasPin: boolean },
): LinkedSurface {
  if (!item) return "unavailable";
  if (opensPanel(item, panelOffered)) return "panel";
  return hasPin ? "pin-popover" : "list-popover";
}
