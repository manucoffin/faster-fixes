import {
  createScriptModuleLoader,
  packageFileUrl,
} from "../script-module-loader.js";
import type { AttachmentsModule, LoadAttachments } from "./contract.js";

/** The Attachments file's name in `dist`, next to the script. */
export const ATTACHMENTS_FILE_NAME = "attachments.iife.js";

/** Where the Attachments file puts its module once evaluated. */
export const ATTACHMENTS_GLOBAL = "FasterFixesAttachments";

function readAttachments(view: Record<string, unknown> | null) {
  const value = view?.[ATTACHMENTS_GLOBAL];
  return typeof value === "object" &&
    value !== null &&
    "createAttachmentTray" in value &&
    typeof value.createAttachmentTray === "function"
    ? (value as AttachmentsModule)
    : null;
}

/**
 * Loads the Attachments file from the CDN, at the exact version of the
 * script, the first time the paperclip is used.
 */
export function createScriptAttachmentsLoader(
  document: Document,
  version: string,
  nonce: string,
): LoadAttachments {
  return createScriptModuleLoader(
    document,
    packageFileUrl(version, ATTACHMENTS_FILE_NAME),
    nonce,
    readAttachments,
  );
}
