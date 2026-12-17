// Pins match on the exact page URL, so these never go through `URL` or
// `URLSearchParams`: serializing a query rewrites its encoding (`%20` becomes
// `+`) and would hide every Pin of the page.

const URL_PARTS = /^([^?#]*)(?:\?([^#]*))?(.*)$/s;

function decodeQueryPart(part: string) {
  try {
    return decodeURIComponent(part.replace(/\+/g, " "));
  } catch {
    return part;
  }
}

// The decoded name and value of each `name=value` pair of the query.
function parsePairs(query: string) {
  return query.split("&").map((pair) => {
    const [name = "", ...value] = pair.split("=");
    return { pair, name: decodeQueryPart(name), value: value.join("=") };
  });
}

/** The first value of a query parameter, decoded, or `null` when absent. */
export function readUrlParam(href: string, name: string): string | null {
  const query = URL_PARTS.exec(href)?.[2];
  const found = query && parsePairs(query).find((p) => p.name === name);
  return found ? decodeQueryPart(found.value) : null;
}

/**
 * The URL with every occurrence of the named query parameters removed, the
 * rest kept character for character, fragment included.
 */
export function withoutUrlParams(href: string, ...names: string[]): string {
  const [, base, query, hash] = URL_PARTS.exec(href) ?? [];
  if (!query) return href;
  const pairs = parsePairs(query);
  const kept = pairs.filter((p) => !names.includes(p.name));
  if (kept.length === pairs.length) return href;
  const rest = kept.map((p) => p.pair).join("&");
  return `${base}${rest ? `?${rest}` : ""}${hash}`;
}
