import "server-only";

import {
  collectExtraOrigins,
  isCoveredByDomain,
  matchesExtraOrigin,
  normalizeExtraOrigin,
} from "./extra-origins";
import { normalizeDomain } from "./normalize-domain";
import {
  type OriginRefusal,
  OriginsRefusedError,
} from "./origins-refused-error";

const WILDCARD = "*";

/**
 * Whether every host `inner` matches is matched by the pattern `outer`. Both
 * `*` stand for one or more characters other than a dot, so `inner` must keep
 * the literal parts of `outer` around its own `*`, and what it adds to them
 * crosses no dot.
 */
function isPatternInsidePattern(inner: string, outer: string): boolean {
  const [innerBefore = "", innerAfter = ""] = inner.split(WILDCARD);
  const [outerBefore = "", outerAfter = ""] = outer.split(WILDCARD);
  if (!innerBefore.startsWith(outerBefore)) return false;
  if (!innerAfter.endsWith(outerAfter)) return false;

  const addedBefore = innerBefore.slice(outerBefore.length);
  const addedAfter = innerAfter.slice(0, innerAfter.length - outerAfter.length);
  return !addedBefore.includes(".") && !addedAfter.includes(".");
}

/**
 * Whether every host an Open origin matches is matched by one Extra origin. A
 * pattern is never inside an exact host, and an exact host is inside a pattern
 * when the pattern matches it.
 */
function isInsideExtraOrigin(openOrigin: string, extraOrigin: string): boolean {
  if (!openOrigin.includes(WILDCARD)) {
    return matchesExtraOrigin(openOrigin, extraOrigin);
  }
  if (!extraOrigin.includes(WILDCARD)) return false;
  return isPatternInsidePattern(openOrigin, extraOrigin);
}

/**
 * Whether a normalised Open origin falls inside the Allowed origins: the
 * domain covers it, or one Extra origin matches every host it matches.
 * Subdomains of an Extra origin are not implied.
 */
export function isInsideAllowedOrigins(
  openOrigin: string,
  allowed: { domain: string; extraOrigins: readonly string[] },
): boolean {
  const domain = normalizeDomain(allowed.domain) ?? allowed.domain;
  if (isCoveredByDomain(openOrigin, domain)) return true;
  return allowed.extraOrigins.some((extraOrigin) =>
    isInsideExtraOrigin(openOrigin, extraOrigin),
  );
}

/**
 * The Open origins a Project may store, from `entries` in the order written:
 * each normalised like an Extra origin, duplicates dropped. Every faulty entry
 * is returned among `refusals`, at its index in `entries`: not a host, or
 * outside the Allowed origins. No stricter rule applies to a wide pattern:
 * an Open origin is public whatever it matches.
 */
function collectOpenOrigins(
  allowed: { domain: string; extraOrigins: readonly string[] },
  entries: readonly string[],
): { origins: string[]; refusals: OriginRefusal[] } {
  const origins: string[] = [];
  const refusals: OriginRefusal[] = [];

  entries.forEach((entry, index) => {
    const host = normalizeExtraOrigin(entry);
    if (!host) {
      refusals.push({
        field: "openOrigins",
        index,
        entry,
        reason: "invalid_host",
      });
      return;
    }
    if (!isInsideAllowedOrigins(host, allowed)) {
      refusals.push({
        field: "openOrigins",
        index,
        entry,
        reason: "outside_allowed_origins",
      });
      return;
    }
    if (!origins.includes(host)) origins.push(host);
  });

  return { origins, refusals };
}

type ProjectOrigins = {
  domain: string;
  extraOrigins: readonly string[];
  /** Left out when the Open origins are not to be checked. */
  openOrigins?: readonly string[];
};

/**
 * The Extra origins and Open origins a Project with `domain` may store, each
 * normalised with duplicates dropped. The Open origins are checked against
 * the Extra origins as they result, the faulty ones aside. Throws an
 * `OriginsRefusedError` carrying every faulty entry of both lists, at its
 * index in the list it was read from.
 */
export function resolveProjectOrigins({
  domain,
  extraOrigins,
  openOrigins,
}: ProjectOrigins): { extraOrigins: string[]; openOrigins?: string[] } {
  const extra = collectExtraOrigins(domain, extraOrigins);
  const open =
    openOrigins === undefined
      ? undefined
      : collectOpenOrigins(
          { domain, extraOrigins: extra.origins },
          openOrigins,
        );

  const refusals = [...extra.refusals, ...(open?.refusals ?? [])];
  if (refusals.length > 0) throw new OriginsRefusedError(refusals);
  return { extraOrigins: extra.origins, openOrigins: open?.origins };
}
