import {
  type FeedbackTitleSource,
  getFeedbackTitle,
} from "@/app/_domains/feedback";
import {
  type FeedbackForIssue,
  formatIssueBodyContent,
  formatIssueTitle,
  measureIssueTimelineLines,
} from "../github/format-issue-body";

// Trello refuses a card description longer than this.
export const TRELLO_DESCRIPTION_MAX_CHARACTERS = 16_384;

const TRUNCATION_NOTE = "_Truncated. The full report is in the dashboard._";

// The Screenshot is attached to the card as a file, so the description never
// embeds a signed URL that would expire.
export type FeedbackForTrelloCard = Omit<FeedbackForIssue, "screenshotUrl">;

// Trello shows a card name on one line.
export function formatTrelloCardName(feedback: FeedbackTitleSource): string {
  return formatIssueTitle({
    description: getFeedbackTitle(feedback).replace(/\s+/g, " ").trim(),
  });
}

/**
 * The shared Markdown body, fitted to Trello's limit. The Timeline gives up
 * entries by class order within what the rest of the description and its
 * footer leave; the content is truncated only when it is still too long, as a
 * last resort. The dashboard link is the fallback for whatever is cut and for
 * a Screenshot that failed to upload, so the footer never gives way.
 */
export function formatTrelloCardDescription(
  feedback: FeedbackForTrelloCard,
): string {
  const issueFeedback = { ...feedback, screenshotUrl: null };
  const footer = `[Faster Fixes](https://faster-fixes.com) · [View in dashboard](${feedback.dashboardUrl})`;
  const describe = (content: string) => `${content}\n\n${footer}`;

  const uncut = describe(formatIssueBodyContent(issueFeedback, Infinity));
  if (uncut.length <= TRELLO_DESCRIPTION_MAX_CHARACTERS) return uncut;

  const timelineLength = measureIssueTimelineLines(issueFeedback);
  const content = formatIssueBodyContent(
    issueFeedback,
    TRELLO_DESCRIPTION_MAX_CHARACTERS - (uncut.length - timelineLength),
  );
  if (describe(content).length <= TRELLO_DESCRIPTION_MAX_CHARACTERS) {
    return describe(content);
  }

  const budget =
    TRELLO_DESCRIPTION_MAX_CHARACTERS -
    `\n\n${TRUNCATION_NOTE}\n\n${footer}`.length;
  return `${content.slice(0, budget).trimEnd()}\n\n${TRUNCATION_NOTE}\n\n${footer}`;
}
