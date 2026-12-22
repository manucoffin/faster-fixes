import type { FeedbackClient, WidgetConfig } from "@fasterfixes/core";

import type { LoadConversation } from "./conversation/contract.js";

type OfferInput = {
  config: WidgetConfig;
  client: FeedbackClient;
  /** Absent when the Widget runs without a way to reach the conversation code. */
  load: LoadConversation | undefined;
};

/**
 * How the conversation panel is reached, or `null` when it is not offered: a
 * server older than it announces nothing, and a client injected before it,
 * such as the marketing demo's, has no Reply methods. Every Feedback then
 * opens the popover.
 */
export function resolveConversationOffer({
  config,
  client,
  load,
}: OfferInput): LoadConversation | null {
  const offered =
    config.conversationOffered === true &&
    typeof client.getReplies === "function" &&
    typeof client.createReply === "function";
  return offered && load ? load : null;
}
