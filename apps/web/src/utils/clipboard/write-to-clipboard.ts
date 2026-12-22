/**
 * Hands the clipboard a pending value so Safari keeps the click's user
 * activation while the copied text is fetched; `writeText` after an `await`
 * would be refused there.
 */
export async function writeToClipboard(text: Promise<string>) {
  if (typeof ClipboardItem === "undefined") {
    await navigator.clipboard.writeText(await text);
    return;
  }
  await navigator.clipboard.write([
    new ClipboardItem({
      "text/plain": text.then(
        (value) => new Blob([value], { type: "text/plain" }),
      ),
    }),
  ]);
}
