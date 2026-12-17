import {
  createScriptModuleLoader,
  packageFileUrl,
} from "../script-module-loader.js";
import type { ConversationModule, LoadConversation } from "./contract.js";

/** The conversation file's name in `dist`, next to the script. */
export const CONVERSATION_FILE_NAME = "conversation.iife.js";

/** Where the conversation file puts its module once evaluated. */
export const CONVERSATION_GLOBAL = "FasterFixesConversation";

function readConversation(view: Record<string, unknown> | null) {
  const value = view?.[CONVERSATION_GLOBAL];
  return typeof value === "object" &&
    value !== null &&
    "createConversationPanel" in value &&
    typeof value.createConversationPanel === "function"
    ? (value as ConversationModule)
    : null;
}

/**
 * Loads the conversation file from the CDN, at the exact version of the
 * script, the first time the panel opens.
 */
export function createScriptConversationLoader(
  document: Document,
  version: string,
  nonce: string,
): LoadConversation {
  return createScriptModuleLoader(
    document,
    packageFileUrl(version, CONVERSATION_FILE_NAME),
    nonce,
    readConversation,
  );
}
