import {
  ATTACHMENT_EXTENSIONS_BY_TYPE,
  ATTACHMENT_FILENAME_MAX_LENGTH,
  ATTACHMENT_MAX_SIZE,
  ATTACHMENTS_PER_PARENT,
  type AttachmentContentType,
} from "./attachment-types";

// Which files of a pick a product surface uploads, and the one sentence it
// shows for those it refuses. The type is read from the extension, since a
// browser leaves it empty or guesses it wrong for a `.log` or a `.csv`.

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

/** The type of the closed list a file name declares, `null` outside it. */
export function getAttachmentContentType(filename: string) {
  if (!filename.includes(".")) return null;
  const extension = filename.split(".").at(-1)?.toLowerCase() ?? "";
  return TYPE_BY_EXTENSION.get(extension) ?? null;
}

export type PickedAttachment<T> = {
  file: T;
  contentType: AttachmentContentType;
};

/**
 * Splits a pick into the files to upload and the sentence for the last one
 * refused, `null` when none was: a refused file never costs the others their
 * place. `taken` counts the Attachments already on the parent.
 */
export function pickAttachments<T extends { name: string; size: number }>(
  files: T[],
  { taken, maxSize = ATTACHMENT_MAX_SIZE }: { taken: number; maxSize?: number },
) {
  const accepted: PickedAttachment<T>[] = [];
  let refusal: string | null = null;

  for (const file of files) {
    const contentType = getAttachmentContentType(file.name);
    if (
      !contentType ||
      file.name.length > ATTACHMENT_FILENAME_MAX_LENGTH ||
      file.size < 1
    ) {
      refusal = "This file type is not supported.";
    } else if (file.size > maxSize) {
      refusal = `Files must be ${maxSize / 1_000_000} MB or less.`;
    } else if (taken + accepted.length >= ATTACHMENTS_PER_PARENT) {
      refusal = `You can attach up to ${ATTACHMENTS_PER_PARENT} files.`;
    } else {
      accepted.push({ file, contentType });
    }
  }

  return { accepted, refusal };
}
