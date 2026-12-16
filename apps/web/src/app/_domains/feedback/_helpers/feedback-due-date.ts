import { z } from "zod";

// A due date is a calendar day with no time and no time zone, so Friday is
// Friday for the whole team. It travels as `YYYY-MM-DD` everywhere and is
// never turned into an instant in someone's time zone; see CONTEXT.md. The
// database stores it as a `DATE`, which Prisma reads as midnight UTC: this
// module is the only place that translates between the two.

const CALENDAR_DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function parseCalendarDay(day: string) {
  const match = CALENDAR_DAY_PATTERN.exec(day);
  if (!match) return null;
  const [year, month, date] = match.slice(1).map(Number) as [
    number,
    number,
    number,
  ];
  // Date.UTC rolls an impossible day over (Feb 30 becomes Mar 2): a round
  // trip that changes the day means it does not exist.
  const instant = new Date(Date.UTC(year, month - 1, date));
  if (
    instant.getUTCFullYear() !== year ||
    instant.getUTCMonth() !== month - 1 ||
    instant.getUTCDate() !== date
  ) {
    return null;
  }
  return { year, month, date };
}

/** Whether `value` is a calendar day as `YYYY-MM-DD`: a date that exists, with no time. */
export function isCalendarDay(value: string) {
  return parseCalendarDay(value) !== null;
}

export const CALENDAR_DAY_MESSAGE = "Expected a calendar date as YYYY-MM-DD.";

/** A calendar day as `YYYY-MM-DD`: a date that exists, with no time. */
export const FeedbackDueDateSchema = z
  .string()
  .refine(isCalendarDay, { message: CALENDAR_DAY_MESSAGE });

/** The value stored for a due date; `null` for none. */
export function toStoredDueDate(day: string | null) {
  return day === null ? null : new Date(`${day}T00:00:00.000Z`);
}

/** The due date a stored value stands for, as `YYYY-MM-DD`; `null` for none. */
export function readStoredDueDate(stored: Date | null) {
  // A row selected without the column reads as no due date.
  return stored ? stored.toISOString().slice(0, 10) : null;
}

/** The calendar day an instant falls on for the person looking, as `YYYY-MM-DD`. */
export function toLocalCalendarDay(instant: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${instant.getFullYear()}-${pad(instant.getMonth() + 1)}-${pad(instant.getDate())}`;
}

/**
 * Midnight of a calendar day in the time zone of the person looking, for a
 * date picker that works on local dates. The inverse of `toLocalCalendarDay`.
 */
export function toLocalMidnight(day: string) {
  const parsed = parseCalendarDay(day);
  if (!parsed) return undefined;
  return new Date(parsed.year, parsed.month - 1, parsed.date);
}

/**
 * Overdue: the due date is before `today`, the calendar day of the person
 * looking, and the Feedback is neither resolved nor Archived. The one
 * definition shared by the rail, the card and the board's filter.
 */
export function isFeedbackOverdue(
  feedback: { dueDate: string | null; status: string },
  today: string,
) {
  return (
    feedback.dueDate !== null &&
    feedback.dueDate < today &&
    feedback.status !== "resolved" &&
    feedback.status !== "archived"
  );
}

/** A due date in words, such as "Dec 16, 2026". */
export function formatDueDate(day: string) {
  const parsed = parseCalendarDay(day);
  if (!parsed) return day;
  return `${MONTHS[parsed.month - 1]} ${parsed.date}, ${parsed.year}`;
}
