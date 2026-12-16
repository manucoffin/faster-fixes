import { describe, expect, it } from "vitest";
import { getApiV1DeprecationHeaders } from "./with-api-v1-deprecation";

describe("getApiV1DeprecationHeaders", () => {
  it("writes the deprecation date as an RFC 9745 structured-field Date", () => {
    const headers = getApiV1DeprecationHeaders({
      deprecatedAt: new Date("2027-01-12T00:00:00.000Z"),
      sunsetAt: new Date("2028-01-12T00:00:00.000Z"),
    });

    expect(headers.Deprecation).toBe("@1799712000");
  });

  it("drops the milliseconds of the deprecation date rather than rounding up", () => {
    const headers = getApiV1DeprecationHeaders({
      deprecatedAt: new Date("2027-01-12T00:00:00.999Z"),
      sunsetAt: new Date("2028-01-12T00:00:00.000Z"),
    });

    expect(headers.Deprecation).toBe("@1799712000");
  });

  it("writes Sunset as an RFC 8594 HTTP-date and links to the migration guide", () => {
    const headers = getApiV1DeprecationHeaders({
      deprecatedAt: new Date("2027-01-12T00:00:00.000Z"),
      sunsetAt: new Date("2028-01-12T00:00:00.000Z"),
    });

    expect(headers).toEqual({
      Deprecation: "@1799712000",
      Sunset: "Wed, 12 Jan 2028 00:00:00 GMT",
      Link: '<https://www.faster-fixes.com/docs/api-reference/migrate-from-v1>; rel="deprecation"; type="text/html"',
    });
  });
});
