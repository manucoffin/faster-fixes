/**
 * The single byte range a `Range` header asks of an object of `size` bytes.
 * A syntactically invalid or multi-part Range answers null, so the whole
 * object is served, as RFC 9110 allows; only a well-formed range past the end
 * is refused.
 */
export function parseByteRange(header: string | null, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  if (!match || (!match[1] && !match[2])) return null;
  const [, first = "", last = ""] = match;
  if (!first) {
    const suffix = Number(last);
    if (suffix === 0 || size === 0) return "unsatisfiable";
    return { start: Math.max(size - suffix, 0), end: size - 1 };
  }
  const start = Number(first);
  if (last && Number(last) < start) return null;
  if (start >= size) return "unsatisfiable";
  return {
    start,
    end: last ? Math.min(Number(last), size - 1) : size - 1,
  };
}
