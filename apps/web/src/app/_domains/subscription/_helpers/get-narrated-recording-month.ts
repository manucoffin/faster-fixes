export type NarratedRecordingMonth = {
  startedAt: Date;
  startsAgainAt: Date;
};

/**
 * The current month of a Subscription's billing period, over which the paid
 * Plans count narrated Recordings. Month k starts at the anchor plus k
 * calendar months, each computed from the anchor so a day the month lacks is
 * clamped to its last day without drifting (31 January, 28 February,
 * 31 March). A monthly Subscription only ever sees k = 0, so one rule serves
 * both intervals. The anchor is the period start, or the Subscription's
 * creation when it has none.
 */
export function getNarratedRecordingMonth({
  periodStart,
  createdAt,
  now,
}: {
  periodStart: Date | null;
  createdAt: Date;
  now: Date;
}): NarratedRecordingMonth {
  const anchor = periodStart ?? createdAt;

  let k =
    (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 +
    (now.getUTCMonth() - anchor.getUTCMonth());
  if (addCalendarMonths(anchor, k) > now) k -= 1;
  // A clock behind the anchor still answers the first month.
  k = Math.max(k, 0);

  return {
    startedAt: addCalendarMonths(anchor, k),
    startsAgainAt: addCalendarMonths(anchor, k + 1),
  };
}

function addCalendarMonths(anchor: Date, months: number): Date {
  const monthIndex = anchor.getUTCMonth() + months;
  const year = anchor.getUTCFullYear() + Math.floor(monthIndex / 12);
  const month = ((monthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

  return new Date(
    Date.UTC(
      year,
      month,
      Math.min(anchor.getUTCDate(), lastDay),
      anchor.getUTCHours(),
      anchor.getUTCMinutes(),
      anchor.getUTCSeconds(),
      anchor.getUTCMilliseconds(),
    ),
  );
}
