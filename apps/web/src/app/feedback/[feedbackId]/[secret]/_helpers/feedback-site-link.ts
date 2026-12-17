import {
  URL_PARAM_FEEDBACK,
  URL_PARAM_TOKEN,
  withoutUrlParams,
} from "@fasterfixes/core";

/**
 * The "Open on the site" link: the Feedback's page URL with `ff_feedback` set
 * to its id, so the Widget opens it. The rest of the URL is kept character for
 * character, since Pins match on the exact page URL. `null` for a page URL
 * that is not `http` or `https`.
 */
export function getFeedbackSiteLink(pageUrl: string, feedbackId: string) {
  if (!/^https?:\/\//i.test(pageUrl)) return null;

  // A forwarded Feedback page must never open the Widget for its reader.
  const cleaned = withoutUrlParams(
    pageUrl,
    URL_PARAM_TOKEN,
    URL_PARAM_FEEDBACK,
  );
  const hashAt = cleaned.indexOf("#");
  const beforeHash = hashAt === -1 ? cleaned : cleaned.slice(0, hashAt);
  const hash = hashAt === -1 ? "" : cleaned.slice(hashAt);
  return `${beforeHash}${querySeparator(beforeHash)}${URL_PARAM_FEEDBACK}=${encodeURIComponent(feedbackId)}${hash}`;
}

// What goes before a new parameter, so the query's existing characters stay.
function querySeparator(beforeHash: string) {
  if (!beforeHash.includes("?")) return "?";
  return /[?&]$/.test(beforeHash) ? "" : "&";
}
