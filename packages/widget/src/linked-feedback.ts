import { readUrlParam, URL_PARAM_FEEDBACK } from "@fasterfixes/core";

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
