// The one closed list of Attachment types, with the extensions each accepts,
// and the caps of every surface. The Widget holds its own copy in
// `@fasterfixes/core`; a test fails when the two differ.

const OFFICE_TYPES = {
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
    "docx",
  ],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ["xlsx"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [
    "pptx",
  ],
} as const;

export const ATTACHMENT_EXTENSIONS_BY_TYPE = {
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/webp": ["webp"],
  "image/gif": ["gif"],
  "application/pdf": ["pdf"],
  "text/plain": ["txt", "log"],
  "text/csv": ["csv"],
  "application/json": ["json"],
  ...OFFICE_TYPES,
} as const satisfies Record<string, readonly string[]>;

export type AttachmentContentType = keyof typeof ATTACHMENT_EXTENSIONS_BY_TYPE;

export const ATTACHMENT_CONTENT_TYPES = Object.keys(
  ATTACHMENT_EXTENSIONS_BY_TYPE,
) as [AttachmentContentType, ...AttachmentContentType[]];

/** 25 MB in decimal units, everywhere but the Widget. */
export const ATTACHMENT_MAX_SIZE = 25_000_000;

/** 4 MB in decimal units: the Widget sends each file through the API server. */
export const WIDGET_ATTACHMENT_MAX_SIZE = 4_000_000;

export const ATTACHMENT_FILENAME_MAX_LENGTH = 255;

/** At most this many Attachments per Feedback and per Comment, on every Plan. */
export const ATTACHMENTS_PER_PARENT = 5;

export function isAttachmentContentType(
  contentType: string,
): contentType is AttachmentContentType {
  return Object.hasOwn(ATTACHMENT_EXTENSIONS_BY_TYPE, contentType);
}

export function isOfficeContentType(contentType: AttachmentContentType) {
  return Object.hasOwn(OFFICE_TYPES, contentType);
}

export type AttachmentFileError = {
  field: "filename" | "content_type" | "size";
  code: string;
  detail: string;
};

/**
 * The rules a declared file breaks, one per field, empty when it may be
 * uploaded: the closed list, an extension the type accepts, a name without a
 * path of 255 characters at most, and a size from 1 byte to `maxSize`.
 */
export function attachmentFileErrors(
  {
    filename,
    contentType,
    size,
  }: { filename: string; contentType: string; size: number },
  maxSize = ATTACHMENT_MAX_SIZE,
): AttachmentFileError[] {
  const errors: AttachmentFileError[] = [];

  if (filename.trim().length === 0) {
    errors.push({
      field: "filename",
      code: "required",
      detail: "The file name is required.",
    });
  } else if (filename.length > ATTACHMENT_FILENAME_MAX_LENGTH) {
    errors.push({
      field: "filename",
      code: "too_long",
      detail: `The file name is ${ATTACHMENT_FILENAME_MAX_LENGTH} characters at most.`,
    });
  } else if (/[/\\]/.test(filename)) {
    errors.push({
      field: "filename",
      code: "invalid_filename",
      detail: "The file name must not contain a path.",
    });
  } else if (isAttachmentContentType(contentType)) {
    const extension = filename.split(".").at(-1)?.toLowerCase() ?? "";
    const accepted: readonly string[] =
      ATTACHMENT_EXTENSIONS_BY_TYPE[contentType];
    if (!filename.includes(".") || !accepted.includes(extension)) {
      errors.push({
        field: "filename",
        code: "extension_mismatch",
        detail: `A file of type ${contentType} must end in ${accepted.map((ext) => `.${ext}`).join(" or ")}.`,
      });
    }
  }

  if (!isAttachmentContentType(contentType)) {
    errors.push({
      field: "content_type",
      code: "unsupported_type",
      detail: "This file type is not supported.",
    });
  }

  if (!Number.isInteger(size) || size < 1) {
    errors.push({
      field: "size",
      code: "too_small",
      detail: "The size is a whole number of bytes, 1 or more.",
    });
  } else if (size > maxSize) {
    errors.push({
      field: "size",
      code: "too_large",
      detail: `Files must be ${maxSize.toLocaleString("en-US")} bytes or less.`,
    });
  }

  return errors;
}

/**
 * A declared file's first refusal as a product surface words it for a person,
 * not for an API caller.
 */
export function toAttachmentFileSentence(error: AttachmentFileError) {
  if (
    error.code === "unsupported_type" ||
    error.code === "extension_mismatch"
  ) {
    return "This file type is not supported.";
  }
  if (error.field === "size" && error.code === "too_large") {
    return "Files must be 25 MB or less.";
  }
  return error.detail;
}
