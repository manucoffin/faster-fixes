const LABEL_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)$/;

/** Whether a bare hostname has two labels or more and a TLD of letters. */
export function isValidDomain(value: string): boolean {
  const parts = value.split(".");
  if (parts.length < 2) return false;
  for (const part of parts) {
    if (!LABEL_REGEX.test(part)) return false;
  }
  const tld = parts[parts.length - 1];
  // TLD must be at least two letters (no all-numeric, no IP)
  return tld !== undefined && /^[a-z]{2,}$/.test(tld);
}

/**
 * Reduce a user-provided domain or URL to its lowercased hostname, without
 * scheme, path, port, `www.` or trailing dot, before any validation. Null
 * when a URL cannot be parsed.
 */
export function reduceToHost(input: string): string | null {
  let value = input.trim().toLowerCase();
  if (!value) return null;

  if (/^[a-z][a-z0-9+.-]*:\/\//.test(value)) {
    try {
      value = new URL(value).hostname;
    } catch {
      return null;
    }
  } else {
    // Drop everything from the first path, query or fragment delimiter.
    value = value.replace(/[/?#].*/s, "");
  }

  value = value.replace(/:\d+$/, "");
  value = value.replace(/^www\./, "");
  return value.replace(/\.$/, "");
}

/**
 * Normalize a user-provided domain or URL to a bare hostname.
 *
 * Accepts: "https://www.acme.com/path", "www.acme.com", "ACME.COM:8080".
 * Returns: "acme.com" (lowercased, no scheme/path/port/www.).
 * Returns null when the input cannot be reduced to a valid domain.
 */
export function normalizeDomain(input: string): string | null {
  const value = reduceToHost(input);
  return value && isValidDomain(value) ? value : null;
}
