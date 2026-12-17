import { STATUS_COLORS } from "@fasterfixes/core";
import type { FeedbackStatus, Labels } from "@fasterfixes/core";

type StatusLabels = Pick<
  Labels,
  "statusNew" | "statusInProgress" | "statusResolved" | "statusArchived"
>;

const STATUS_WORDS: Record<FeedbackStatus, keyof StatusLabels> = {
  new: "statusNew",
  in_progress: "statusInProgress",
  resolved: "statusResolved",
  closed: "statusArchived",
};

/**
 * The Status as the panel's header shows it, its dot's colour and its word.
 * A Status this build does not know, from a newer server, reads as New, as
 * the Pin's colour does.
 */
export function describeStatus(status: string, labels: StatusLabels) {
  const known = (Object.keys(STATUS_WORDS) as FeedbackStatus[]).find(
    (candidate) => candidate === status,
  );
  const key = known ?? "new";
  return { color: STATUS_COLORS[key], word: labels[STATUS_WORDS[key]] };
}
