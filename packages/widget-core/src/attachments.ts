// The Widget's copy of the closed list of Attachment types and of its caps.
// The server holds the reference list; a test of the web app fails when the
// two differ.

export const ATTACHMENT_EXTENSIONS_BY_TYPE = {
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/webp": ["webp"],
  "image/gif": ["gif"],
  "application/pdf": ["pdf"],
  "text/plain": ["txt", "log"],
  "text/csv": ["csv"],
  "application/json": ["json"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
    "docx",
  ],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ["xlsx"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [
    "pptx",
  ],
} as const satisfies Record<string, readonly string[]>;

export type AttachmentContentType = keyof typeof ATTACHMENT_EXTENSIONS_BY_TYPE;

/** At most this many Attachments per Feedback, on every Plan. */
export const ATTACHMENTS_PER_PARENT = 5;

/** 4 MB in decimal units: the Widget sends each file through the API server. */
export const WIDGET_ATTACHMENT_MAX_SIZE = 4_000_000;

const TYPE_BY_EXTENSION = new Map<string, AttachmentContentType>(
  Object.entries(ATTACHMENT_EXTENSIONS_BY_TYPE).flatMap(
    ([contentType, extensions]) =>
      extensions.map(
        (extension) =>
          [extension, contentType as AttachmentContentType] as const,
      ),
  ),
);

/** The extensions the system picker is restricted to, as its `accept`. */
export const ATTACHMENT_PICKER_ACCEPT = [...TYPE_BY_EXTENSION.keys()]
  .map((extension) => `.${extension}`)
  .join(",");

/**
 * The type of the closed list a file name declares, `null` outside it. Read
 * from the extension, since a browser leaves the type empty or guesses it
 * wrong for a `.log` or a `.csv`.
 */
export function getAttachmentContentType(filename: string) {
  const dot = filename.lastIndexOf(".");
  if (dot === -1) return null;
  const extension = filename.slice(dot + 1).toLowerCase();
  return TYPE_BY_EXTENSION.get(extension) ?? null;
}
