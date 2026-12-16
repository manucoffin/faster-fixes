import {
  formatApiV1Day,
  getApiV1Deprecation,
  getApiV1RemovalDate,
} from "@/app/_constants/api-v1-deprecation";

type ApiV1DateProps = {
  /**
   * `deprecation`: v1 is announced as deprecated. `sunset`: v1 is turned off
   * by default. `removal`: its code is removed.
   */
  of: "deprecation" | "sunset" | "removal";
};

/**
 * A date of the end of v1 in the docs, read from the one place that holds
 * them, so that a postponed `Sunset` updates every page.
 */
export function ApiV1Date({ of }: ApiV1DateProps) {
  const deprecation = getApiV1Deprecation();
  if (!deprecation) return <>a date not announced yet</>;

  const date = {
    deprecation: deprecation.deprecatedAt,
    sunset: deprecation.sunsetAt,
    removal: getApiV1RemovalDate(deprecation),
  }[of];
  return <time dateTime={date.toISOString()}>{formatApiV1Day(date)}</time>;
}
