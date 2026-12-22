import {
  createScriptModuleLoader,
  packageFileUrl,
} from "../script-module-loader.js";
import type { LoadRecorder, RecorderModule } from "./contract.js";

/** The recorder file's name in `dist`, next to the script. */
export const RECORDER_FILE_NAME = "recorder.iife.js";

/** Where the recorder file puts its module once evaluated. */
export const RECORDER_GLOBAL = "FasterFixesRecorder";

/**
 * The recorder file on the CDN, at the exact version of the script that loads
 * it, so the two can never be out of step while the script follows the major.
 */
export function recorderFileUrl(version: string) {
  return packageFileUrl(version, RECORDER_FILE_NAME);
}

function readRecorder(view: Record<string, unknown> | null) {
  const value = view?.[RECORDER_GLOBAL];
  return typeof value === "object" &&
    value !== null &&
    "startRecording" in value &&
    typeof value.startRecording === "function"
    ? (value as RecorderModule)
    : null;
}

/** Loads the recorder file once per page session, see `createScriptModuleLoader`. */
export function createScriptRecorderLoader(
  document: Document,
  src: string,
  nonce: string,
): LoadRecorder {
  return createScriptModuleLoader(document, src, nonce, readRecorder);
}
