import { getNarratedRecordingMonth } from "./get-narrated-recording-month";

export type EmailCeilingPeriod = {
  startedAt: Date;
  resetsAt: Date;
};

/**
 * The period the Email ceiling is counted over. On the free Plan, the calendar
 * month in UTC. On a paid Plan, the current month of the Subscription's billing
 * period, the window the narrated Recordings already use: the billing period
 * itself on a monthly Subscription, and a monthly slice of it on an annual one,
 * whose levels are sized per month.
 */
export function getEmailCeilingPeriod({
  subscription,
  now,
}: {
  /** The Subscription granting a paid Plan, `null` on the free Plan. */
  subscription: { periodStart: Date | null; createdAt: Date } | null;
  now: Date;
}): EmailCeilingPeriod {
  if (subscription) {
    const month = getNarratedRecordingMonth({
      periodStart: subscription.periodStart,
      createdAt: subscription.createdAt,
      now,
    });
    return { startedAt: month.startedAt, resetsAt: month.startsAgainAt };
  }

  return {
    startedAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    resetsAt: new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
    ),
  };
}
