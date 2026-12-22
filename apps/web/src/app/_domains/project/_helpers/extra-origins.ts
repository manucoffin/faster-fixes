import "server-only";

import { getPublicSuffix } from "tldts";

import { EXTRA_ORIGINS_CEILING } from "./extra-origins-ceiling";
import type {
  ExtraOriginRefusalReason,
  OriginRefusal,
} from "./origins-refused-error";
import {
  isValidDomain,
  normalizeDomain,
  reduceToHost,
} from "./normalize-domain";

const WILDCARD = "*";

// Letters, so that a `*` in the last label still reads as a TLD: `mysite.*`
// is then refused as too broad rather than as not a host.
const WILDCARD_STAND_IN = "zz";

function countWildcards(value: string): number {
  return value.split(WILDCARD).length - 1;
}

/**
 * An entry reduced the way the domain is: lower case, without scheme, `www.`,
 * port or path, keeping one `*`. Null when it is not a host, or holds more
 * than one `*`.
 */
export function normalizeExtraOrigin(entry: string): string | null {
  const host = reduceToHost(entry);
  if (!host) return null;

  const wildcards = countWildcards(host);
  if (wildcards > 1) return null;
  // The `*` stands for at least one character other than a dot, so the
  // pattern is a host when one of its matches is.
  const sample = host.replace(WILDCARD, WILDCARD_STAND_IN);
  return isValidDomain(sample) ? host : null;
}

/**
 * Whether a pattern opens hosts of other people wholesale: its `*` sits in the
 * public suffix, or the label directly under the public suffix has no literal
 * part. The private section of the Public Suffix List counts, which is what
 * makes `vercel.app` or `pages.dev` a suffix.
 */
function isTooBroad(pattern: string): boolean {
  const labels = pattern.split(".");
  const suffix = getPublicSuffix(pattern.replace(WILDCARD, WILDCARD_STAND_IN), {
    allowPrivateDomains: true,
    extractHostname: false,
  });
  const suffixLength = suffix ? suffix.split(".").length : 1;
  const underSuffix = labels.length - suffixLength - 1;
  const wildcardLabel = labels.findIndex((label) => label.includes(WILDCARD));

  return wildcardLabel > underSuffix || labels[underSuffix] === WILDCARD;
}

// A pattern's matches all end with what follows its `*`, which never crosses a
// dot, so the endsWith test holds for patterns as for hosts.
export function isCoveredByDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/**
 * Tells whether a request host is one an Extra origin names. The whole host
 * is compared, so neither a prefix nor a suffix look-alike passes, and the
 * subdomains of an Extra origin are not implied. A `*` stands for one or more
 * characters other than a dot.
 */
export function matchesExtraOrigin(host: string, extraOrigin: string): boolean {
  if (!extraOrigin.includes(WILDCARD)) return host === extraOrigin;

  const [before = "", after = ""] = extraOrigin.split(WILDCARD);
  if (host.length <= before.length + after.length) return false;
  if (!host.startsWith(before) || !host.endsWith(after)) return false;

  return !host.slice(before.length, host.length - after.length).includes(".");
}

function refusalReasonOf(
  host: string,
  domain: string,
): ExtraOriginRefusalReason | null {
  if (host.includes(WILDCARD) && isTooBroad(host)) return "wildcard_too_broad";
  if (isCoveredByDomain(host, domain)) return "covered_by_domain";
  return null;
}

/**
 * The Extra origins a Project with `domain` may store, from `entries` in the
 * order written: each normalised, duplicates dropped. Every faulty entry is
 * returned among `refusals`, at its index in `entries`: not a host, a pattern
 * too broad, already covered by the domain or one of its subdomains, or the
 * first entry past the ceiling, counted once duplicates are dropped.
 */
export function collectExtraOrigins(
  domain: string,
  entries: readonly string[],
): { origins: string[]; refusals: OriginRefusal[] } {
  const normalizedDomain = normalizeDomain(domain) ?? domain;
  const origins: string[] = [];
  const refusals: OriginRefusal[] = [];
  let pastCeiling = false;

  entries.forEach((entry, index) => {
    const host = normalizeExtraOrigin(entry);
    if (!host) {
      refusals.push({
        field: "extraOrigins",
        index,
        entry,
        reason: "invalid_host",
      });
      return;
    }
    const reason = refusalReasonOf(host, normalizedDomain);
    if (reason) {
      refusals.push({ field: "extraOrigins", index, entry, reason });
      return;
    }
    if (origins.includes(host)) return;
    if (origins.length === EXTRA_ORIGINS_CEILING) {
      // Only the first entry past the ceiling is pointed at.
      if (!pastCeiling) {
        refusals.push({
          field: "extraOrigins",
          index,
          entry,
          reason: "too_big",
        });
      }
      pastCeiling = true;
      return;
    }
    origins.push(host);
  });

  return { origins, refusals };
}
