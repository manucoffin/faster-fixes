import {
  type AttachmentContentType,
  isOfficeContentType,
} from "./attachment-types";

/** How many first bytes of a file the content check reads. */
export const ATTACHMENT_CONTENT_SAMPLE_SIZE = 8192;

function startsWith(bytes: Uint8Array, signature: readonly number[], at = 0) {
  return signature.every((byte, index) => bytes[at + index] === byte);
}

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const RIFF = ascii("RIFF");
const WEBP = ascii("WEBP");
const GIF87A = ascii("GIF87a");
const GIF89A = ascii("GIF89a");
const PDF = ascii("%PDF-");
// A local file header: an Office document is a ZIP container.
const ZIP = [0x50, 0x4b, 0x03, 0x04];

const BINARY_SIGNATURES: ((bytes: Uint8Array) => boolean)[] = [
  (bytes) => startsWith(bytes, PNG),
  (bytes) => startsWith(bytes, JPEG),
  (bytes) => startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8),
  (bytes) => startsWith(bytes, GIF87A) || startsWith(bytes, GIF89A),
  (bytes) => startsWith(bytes, PDF),
  (bytes) => startsWith(bytes, ZIP),
];

// UTF-8 with no NUL. The sample may cut a character in two at its end, so a
// truncated last sequence is accepted when the sample is not the whole file.
function isUtf8Text(bytes: Uint8Array, isWholeFile: boolean) {
  if (bytes.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes, {
      stream: !isWholeFile,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether the first bytes of a file match its declared type: the signature
 * of an image or a PDF, the ZIP container of an Office document, and for a
 * text type UTF-8 with no NUL that carries none of the binary signatures.
 * Nothing deeper is looked at.
 */
export function attachmentContentMatches(
  contentType: AttachmentContentType,
  sample: Uint8Array,
  fileSize: number,
): boolean {
  if (isOfficeContentType(contentType)) return startsWith(sample, ZIP);

  switch (contentType) {
    case "image/png":
      return startsWith(sample, PNG);
    case "image/jpeg":
      return startsWith(sample, JPEG);
    case "image/webp":
      return startsWith(sample, RIFF) && startsWith(sample, WEBP, 8);
    case "image/gif":
      return startsWith(sample, GIF87A) || startsWith(sample, GIF89A);
    case "application/pdf":
      return startsWith(sample, PDF);
    default:
      return (
        !BINARY_SIGNATURES.some((matches) => matches(sample)) &&
        isUtf8Text(sample, sample.length >= fileSize)
      );
  }
}
