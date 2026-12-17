import { normalizeDomain } from "./normalize-domain";

// Checked via URL.hostname — parsed, so "localhost.evil.com" does NOT match.
const LOCALHOST_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1"]);

function isLocalhostUrl(url: string): boolean {
  try {
    return LOCALHOST_HOSTNAMES.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** What the Allowed origins are read from: the whole Project, never a field. */
export type AllowedOriginsProject = { domain: string };

/**
 * The URL a Widget request comes from: its `Origin` header, or its `Referer`
 * when the browser sent no `Origin`.
 */
export function readRequestOrigin(headers: Headers): string | null {
  return headers.get("origin") ?? headers.get("referer");
}

/**
 * Tells whether a URL is on one of the Project's Allowed origins: its
 * registered domain, or any subdomain of it, after normalization (lowercased,
 * www. stripped). Protocol, port, and path are ignored, so https://acme.com,
 * http://www.acme.com, and https://staging.acme.com all match a project
 * domain of "acme.com".
 *
 * Subdomains match via a leading-dot boundary (".acme.com"), so look-alikes
 * like "evil-acme.com" and "acme.com.evil.com" do NOT match.
 *
 * Localhost URLs are always allowed so developers can test the widget before
 * deploying. The browser Origin header cannot be spoofed by web pages, so
 * this is safe — only code running on the developer's machine can produce a
 * localhost origin. The project identifier (X-API-Key header) is still
 * required to resolve the project.
 *
 * It takes the Project rather than its domain so that no caller can leave
 * out part of the Allowed origins, and a URL rather than headers so that the
 * Widget routes and any check of a pasted URL share one verdict.
 */
export function isAllowedOrigin(
  url: string | null,
  project: AllowedOriginsProject,
): boolean {
  if (!url) return false;

  if (isLocalhostUrl(url)) return true;

  const requestDomain = normalizeDomain(url);
  const expected = normalizeDomain(project.domain);
  if (!requestDomain || !expected) return false;

  return requestDomain === expected || requestDomain.endsWith(`.${expected}`);
}
