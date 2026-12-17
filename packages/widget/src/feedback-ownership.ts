import type { FeedbackItem } from "@fasterfixes/core";

/**
 * Whether the popover draws Edit and Delete for a Feedback. Only the
 * Reviewer's own may be changed; an item without `own` comes from a server
 * older than it and keeps both, as it always has. Display only: the server
 * refuses another Reviewer's edit either way.
 */
export function canChangeFeedback(item: Pick<FeedbackItem, "own">): boolean {
  return item.own !== false;
}
