import {
  type ExtraOriginRefusal,
  ExtraOriginsRefusedError,
} from "./extra-origins-refused-error";
import { normalizeDomain } from "./normalize-domain";

/** The most Extra origins a Project holds, on every Plan and when self-hosted. */
export const EXTRA_ORIGINS_CEILING = 3;

/**
 * An entry reduced the way the domain is: lower case, without scheme, `www.`,
 * port or path. Null when it is not a host.
 */
export function normalizeExtraOrigin(entry: string): string | null {
  return normalizeDomain(entry);
}

function isCoveredByDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/**
 * Tells whether a normalised request host is one an Extra origin names. The
 * whole host is compared, so neither a prefix nor a suffix look-alike passes,
 * and the subdomains of an Extra origin are not implied.
 */
export function matchesExtraOrigin(host: string, extraOrigin: string): boolean {
  return host === extraOrigin;
}

/**
 * The Extra origins a Project with `domain` may store, from `entries` in the
 * order written: each normalised, duplicates dropped. Throws an
 * `ExtraOriginsRefusedError` carrying every faulty entry, at its index in
 * `entries`: not a host, already covered by the domain or one of its
 * subdomains, or the first entry past the ceiling, counted once duplicates
 * are dropped.
 */
export function resolveExtraOrigins(
  domain: string,
  entries: readonly string[],
): string[] {
  const normalizedDomain = normalizeDomain(domain) ?? domain;
  const extraOrigins: string[] = [];
  const refusals: ExtraOriginRefusal[] = [];
  let pastCeiling = false;

  entries.forEach((entry, index) => {
    const host = normalizeExtraOrigin(entry);
    if (!host) {
      refusals.push({ index, entry, reason: "invalid_host" });
      return;
    }
    if (isCoveredByDomain(host, normalizedDomain)) {
      refusals.push({ index, entry, reason: "covered_by_domain" });
      return;
    }
    if (extraOrigins.includes(host)) return;
    if (extraOrigins.length === EXTRA_ORIGINS_CEILING) {
      // Only the first entry past the ceiling is pointed at.
      if (!pastCeiling) refusals.push({ index, entry, reason: "too_big" });
      pastCeiling = true;
      return;
    }
    extraOrigins.push(host);
  });

  if (refusals.length > 0) throw new ExtraOriginsRefusedError(refusals);
  return extraOrigins;
}
