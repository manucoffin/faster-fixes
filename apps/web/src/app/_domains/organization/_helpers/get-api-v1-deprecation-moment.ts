import type { ApiV1Deprecation } from "@/app/_constants/api-v1-deprecation";

/**
 * The five moments the `owner` and `admin` of an Organization that still calls
 * v1 are told about its end (ADR-0035), from the earliest to the latest.
 */
export const API_V1_DEPRECATION_MOMENTS = [
  "deprecation",
  "six_months",
  "three_months",
  "one_month",
  "one_week",
] as const;

export type ApiV1DeprecationMoment =
  (typeof API_V1_DEPRECATION_MOMENTS)[number];

/** When a moment falls: the deprecation itself, or a span before `Sunset`. */
export function getApiV1DeprecationMomentDate(
  moment: ApiV1DeprecationMoment,
  { deprecatedAt, sunsetAt }: ApiV1Deprecation,
): Date {
  if (moment === "deprecation") return deprecatedAt;
  const date = new Date(sunsetAt);
  if (moment === "one_week") {
    date.setUTCDate(date.getUTCDate() - 7);
    return date;
  }
  const months = { six_months: 6, three_months: 3, one_month: 1 }[moment];
  date.setUTCMonth(date.getUTCMonth() - months);
  return date;
}

/**
 * The latest moment that has passed at `now`, the one a daily run sends: a
 * missed moment is never sent late once a later one has passed. Null before
 * the deprecation starts and from `Sunset` on, when nothing is left to warn.
 */
export function getApiV1DeprecationMoment(
  deprecation: ApiV1Deprecation,
  now: Date,
): ApiV1DeprecationMoment | null {
  if (now.getTime() >= deprecation.sunsetAt.getTime()) return null;
  const passed = API_V1_DEPRECATION_MOMENTS.filter(
    (moment) =>
      getApiV1DeprecationMomentDate(moment, deprecation).getTime() <=
      now.getTime(),
  );
  return passed.at(-1) ?? null;
}
