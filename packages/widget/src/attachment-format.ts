// Shared by the Pin popover's read-only chips, in the script, and the comment
// form's chips, in the Attachments file.

/** A size in decimal units, as the caps are written: "512 B", "84 KB", "3.2 MB". */
export function formatFileSize(bytes: number) {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 999_500) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

/** The extension in capitals, shown in place of a thumbnail. */
export function formatExtensionBadge(filename: string) {
  const dot = filename.lastIndexOf(".");
  return dot === -1 ? "" : filename.slice(dot + 1, dot + 5).toUpperCase();
}
