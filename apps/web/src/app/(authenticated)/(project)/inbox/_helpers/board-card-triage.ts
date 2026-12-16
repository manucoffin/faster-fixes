import { isFeedbackOverdue } from "@/app/_domains/feedback";

// The triage fields as the board card shows them. `today` is the calendar day
// of the person looking, as `YYYY-MM-DD`, so a test can pin it.

/** The most Labels a card shows before "+N" stands for the others. */
export const CARD_LABEL_LIMIT = 4;

function toUtcDay(day: string) {
  return new Date(`${day}T00:00:00.000Z`);
}

function addDays(day: string, days: number) {
  const instant = toUtcDay(day);
  instant.setUTCDate(instant.getUTCDate() + days);
  return instant.toISOString().slice(0, 10);
}

// "Dec 16", with the year only when it is not the current one.
function formatShortDay(day: string, today: string) {
  return toUtcDay(day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
    // The day was built at midnight UTC: read back in UTC it cannot shift.
    timeZone: "UTC",
  });
}

/**
 * The due date of a card in words: "Due today", "Due tomorrow", "Due Dec 16",
 * or "Overdue since Dec 11" when overdue. `null` with no due date.
 */
export function describeCardDueDate(
  feedback: { dueDate: string | null; status: string },
  today: string,
) {
  const { dueDate } = feedback;
  if (dueDate === null) return null;

  if (isFeedbackOverdue(feedback, today)) {
    return {
      text: `Overdue since ${formatShortDay(dueDate, today)}`,
      isOverdue: true,
    };
  }

  if (dueDate === today) return { text: "Due today", isOverdue: false };
  if (dueDate === addDays(today, 1)) {
    return { text: "Due tomorrow", isOverdue: false };
  }
  return {
    text: `Due ${formatShortDay(dueDate, today)}`,
    isOverdue: false,
  };
}

/** The Labels a card shows, and the ones "+N" stands for. */
export function splitCardLabels<TLabel>(labels: TLabel[]) {
  return {
    shown: labels.slice(0, CARD_LABEL_LIMIT),
    hidden: labels.slice(CARD_LABEL_LIMIT),
  };
}
