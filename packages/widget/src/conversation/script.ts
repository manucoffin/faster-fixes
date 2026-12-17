// The conversation file the script embed inserts from the CDN, built as
// `dist/conversation.iife.js`. It hands its module to the script through a
// global, since a classic script has no exports.
import { createConversationPanel } from "./panel.js";
import { CONVERSATION_GLOBAL } from "./script-loader.js";

Object.assign(window, {
  [CONVERSATION_GLOBAL]: { createConversationPanel },
});
