import { STORAGE_KEY_TOKEN, URL_PARAM_TOKEN } from "../constants.js";
import { readUrlParam, withoutUrlParams } from "./url-param.js";

/**
 * Reads the reviewer token from URL query params or localStorage.
 * If found in URL, stores it in localStorage and strips it from the URL,
 * leaving the rest of the URL and the router's history state as they were.
 * Returns the token or null if not found.
 */
export function resolveReviewerToken(): string | null {
  if (typeof window === "undefined") return null;

  const href = window.location.href;
  const urlToken = readUrlParam(href, URL_PARAM_TOKEN);

  if (urlToken) {
    localStorage.setItem(STORAGE_KEY_TOKEN, urlToken);
    window.history.replaceState(
      window.history.state,
      "",
      withoutUrlParams(href, URL_PARAM_TOKEN),
    );
    return urlToken;
  }

  // Fall back to localStorage
  return localStorage.getItem(STORAGE_KEY_TOKEN);
}
