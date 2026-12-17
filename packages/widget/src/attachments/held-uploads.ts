type HeldItem = {
  /** Set once the server stored the file. */
  id: string | null;
  /** The file waiting for Submit, `null` once uploaded or never held. */
  held: object | null;
};

/**
 * Uploads the files held until Submit, one at a time in the order they were
 * added, and resolves with the ids of every item. A failure rejects there:
 * the items uploaded before it keep their id, so a retry sends only what is
 * still held.
 */
export async function uploadHeldFiles<T extends HeldItem>(
  items: readonly T[],
  upload: (item: T, held: NonNullable<T["held"]>) => Promise<string>,
) {
  for (const item of items) {
    const { held } = item;
    if (held === null || item.id !== null) continue;
    item.id = await upload(item, held);
    item.held = null;
  }
  return items.flatMap((item) => (item.id === null ? [] : [item.id]));
}
