import { STORAGE_KEY_TOKEN, URL_PARAM_TOKEN } from "../constants.js";
import { readUrlParam, withoutUrlParams } from "./url-param.js";

/**
 * Reads the reviewer token from URL query params or localStorage.
 * If found in URL, stores it in localStorage and strips it from the URL,
 * leaving the rest of the URL and the router's history state as they were.
 * Returns the token or null if not found. When the browser blocks storage, a
 * token from the URL lasts as long as the page.
 */
export function resolveReviewerToken(): string | null {
  if (typeof window === "undefined") return null;

  const href = window.location.href;
  const urlToken = readUrlParam(href, URL_PARAM_TOKEN);

  if (urlToken) {
    storeToken(urlToken);
    window.history.replaceState(
      window.history.state,
      "",
      withoutUrlParams(href, URL_PARAM_TOKEN),
    );
    return urlToken;
  }

  return readStoredToken();
}

// Reading `localStorage` itself throws when the browser blocks site data.
function storeToken(token: string) {
  try {
    localStorage.setItem(STORAGE_KEY_TOKEN, token);
  } catch {
    // The token still serves this page
  }
}

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY_TOKEN);
  } catch {
    return null;
  }
}
