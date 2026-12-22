import { matchesExtraOrigin } from "./extra-origins";
import { normalizeDomain } from "./normalize-domain";

// Checked via URL.hostname — parsed, so "localhost.evil.com" does NOT match.
const LOCALHOST_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1"]);

/** The hostname as the browser sent it, `www.` included. */
function readSentHost(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/\.$/, "");
  } catch {
    return null;
  }
}

function isLocalhostUrl(url: string): boolean {
  try {
    return LOCALHOST_HOSTNAMES.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** What the Allowed origins are read from: the whole Project, never a field. */
export type AllowedOriginsProject = {
  domain: string;
  extraOrigins: readonly string[];
};

/**
 * The URL a Widget request comes from: its `Origin` header, or its `Referer`
 * when the browser sent no `Origin`.
 */
export function readRequestOrigin(headers: Headers): string | null {
  return headers.get("origin") ?? headers.get("referer");
}

/**
 * Tells whether a URL is on one of the Project's Allowed origins: its
 * registered domain, any subdomain of it, or one of its Extra origins, after
 * normalization (lowercased, www. stripped). Protocol, port, and path are ignored, so https://acme.com,
 * http://www.acme.com, and https://staging.acme.com all match a project
 * domain of "acme.com".
 *
 * Subdomains match via a leading-dot boundary (".acme.com"), so look-alikes
 * like "evil-acme.com" and "acme.com.evil.com" do NOT match. An Extra origin
 * matches its own host only, or the hosts its one `*` stands for, never
 * across a dot: its subdomains are not implied.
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
  if (!requestDomain) return false;

  const expected = normalizeDomain(project.domain);
  if (
    expected &&
    (requestDomain === expected || requestDomain.endsWith(`.${expected}`))
  ) {
    return true;
  }

  return matchesAnyOrigin(url, requestDomain, project.extraOrigins);
}

// A pattern is also tried on the host as sent, so that `*.mysite.pages.dev`
// covers `www.mysite.pages.dev`.
function matchesAnyOrigin(
  url: string,
  requestDomain: string,
  origins: readonly string[],
): boolean {
  const sentHost = readSentHost(url);
  const hosts = sentHost ? [requestDomain, sentHost] : [requestDomain];
  return origins.some((origin) =>
    hosts.some((host) => matchesExtraOrigin(host, origin)),
  );
}

/** What the Open origins are read from: the whole Project, never a field. */
export type OpenOriginsProject = AllowedOriginsProject & {
  openOrigins: readonly string[];
};

/**
 * Tells whether a URL is on an Allowed origin that one of the Project's Open
 * origins matches, compared the way an Extra origin is: the whole host, its
 * subdomains not implied, a `*` never crossing a dot. A stored Open origin
 * outside the Allowed origins therefore opens nothing, and localhost, which
 * no Open origin can name, is never open. Whether the Widget is enabled and
 * the Plan includes Open origins is decided by the caller.
 */
export function isOnOpenOrigin(
  url: string | null,
  project: OpenOriginsProject,
): boolean {
  if (!url || isLocalhostUrl(url)) return false;
  if (!isAllowedOrigin(url, project)) return false;

  const requestDomain = normalizeDomain(url);
  if (!requestDomain) return false;
  return matchesAnyOrigin(url, requestDomain, project.openOrigins);
}
