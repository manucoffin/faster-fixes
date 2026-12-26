/**
 * Whether `key` is a plain object key below `prefix`. A key read from a URL or
 * from a column its owner can write is untrusted: URL parsing resolves `..`,
 * `%2e%2e` and `\`, and `?` opens a query, so a prefix test alone lets such a
 * key reach another object, or the bucket itself.
 */
export function isStorageKeyUnder(key: string, prefix: `${string}/`) {
  return (
    key.startsWith(prefix) &&
    key.split("/").every((part) => /^[\w-][\w.-]*$/.test(part))
  );
}
