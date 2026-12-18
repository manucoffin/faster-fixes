/** An entry as typed, compared loosely: the server normalises it further. */
function comparable(entry: string): string {
  return entry.trim().toLowerCase();
}

/** Whether the list typed differs from the list stored, entry by entry. */
export function hasOpenOriginsChanged(
  stored: readonly string[],
  typed: readonly string[],
): boolean {
  return (
    stored.length !== typed.length ||
    typed.some((entry, index) => comparable(entry) !== stored[index])
  );
}

/**
 * The entries typed that are not already stored, each once, so saving can
 * name them in its confirmation. Blank entries are left to the server.
 */
export function listNewOpenOrigins(
  stored: readonly string[],
  typed: readonly string[],
): string[] {
  const added: string[] = [];
  for (const entry of typed) {
    const value = comparable(entry);
    if (value && !stored.includes(value) && !added.includes(value)) {
      added.push(value);
    }
  }
  return added;
}
