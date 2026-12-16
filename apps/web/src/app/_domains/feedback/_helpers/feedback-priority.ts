import { z } from "zod";

// The Priorities a Feedback can have, most urgent first; see CONTEXT.md. The
// database stores each as the number at its rank below, so it can sort and
// page on them. The number appears in no contract and no Activity entry: this
// module is the only place that translates it.
export const FEEDBACK_PRIORITIES = ["urgent", "high", "medium", "low"] as const;

export const FeedbackPriorityEnum = z.enum(FEEDBACK_PRIORITIES);

export type FeedbackPriority = z.infer<typeof FeedbackPriorityEnum>;

const NUMBER_BY_PRIORITY: Record<FeedbackPriority, number> = {
  low: 1,
  medium: 2,
  high: 3,
  urgent: 4,
};

const PRIORITY_LABELS: Record<FeedbackPriority, string> = {
  urgent: "Urgent",
  high: "High",
  medium: "Medium",
  low: "Low",
};

/** The stored number of a Priority; `null` for none. */
export function toStoredPriority(priority: FeedbackPriority | null) {
  return priority === null ? null : NUMBER_BY_PRIORITY[priority];
}

/** The Priority a stored number stands for; `null` for none or an unknown number. */
export function readStoredPriority(
  stored: number | null,
): FeedbackPriority | null {
  return (
    FEEDBACK_PRIORITIES.find((p) => NUMBER_BY_PRIORITY[p] === stored) ?? null
  );
}

/** The dashboard's word for a Priority. */
export function getFeedbackPriorityLabel(priority: FeedbackPriority) {
  return PRIORITY_LABELS[priority];
}
