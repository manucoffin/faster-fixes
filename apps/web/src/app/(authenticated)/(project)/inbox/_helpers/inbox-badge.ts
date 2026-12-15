export type InboxBadgeCounts = {
  newCount: number;
  awaitingReplyCount: number;
  // Feedback both New and Awaiting reply, counted in each of the two above.
  newAndAwaitingReplyCount: number;
};

/**
 * The sidebar badge: the Feedback that are New or Awaiting reply, each counted
 * once, and an accessible label giving both counts.
 */
export function getInboxBadge({
  newCount,
  awaitingReplyCount,
  newAndAwaitingReplyCount,
}: InboxBadgeCounts) {
  return {
    count: newCount + awaitingReplyCount - newAndAwaitingReplyCount,
    label: `${newCount} new feedback, ${awaitingReplyCount} awaiting reply`,
  };
}
