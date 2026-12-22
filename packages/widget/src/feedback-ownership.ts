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

/**
 * Whether a Feedback opens the conversation panel rather than the popover:
 * the Reviewer's own, when the panel is offered. An item without `own`, from
 * an older server, keeps the popover.
 */
export function opensPanel(
  item: Pick<FeedbackItem, "own">,
  panelOffered: boolean,
): boolean {
  return panelOffered && item.own === true;
}
