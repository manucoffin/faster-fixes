import { describe, expect, it } from "vitest";

import { redactUmamiPayload } from "@/utils/analytics/redact-umami-payload";

const ORIGIN = "https://app.test";

function redact(url: string, referrer = "") {
  return redactUmamiPayload({ website: "site_1", url, referrer }, ORIGIN);
}

describe("redactUmamiPayload", () => {
  it("leaves an ordinary page and the other fields untouched", () => {
    expect(redact(`${ORIGIN}/docs/webhooks#retries`)).toEqual({
      website: "site_1",
      url: `${ORIGIN}/docs/webhooks#retries`,
      referrer: "",
    });
  });

  it.each([
    "/review/s3cret",
    "/feedback/fb_1/s3cret",
    "/testimonial/s3cret/decline",
    "/stop/rev_1/s3cret",
  ])("cancels the send for the secret page %s", (path) => {
    expect(redact(`${ORIGIN}${path}`)).toBe(false);
    expect(redact(path)).toBe(false);
  });

  it("drops query parameters other than the campaign ones", () => {
    expect(
      redact(`${ORIGIN}/reset-password?token=s3cret&utm_source=news`),
    ).toMatchObject({ url: `${ORIGIN}/reset-password?utm_source=news` });
    expect(redact("/login?sig=s3cret")).toMatchObject({ url: "/login" });
  });

  it("drops a referrer that is a secret page of the app", () => {
    expect(redact("/", "/review/s3cret")).toMatchObject({ referrer: "" });
    expect(redact("/", `${ORIGIN}/review/s3cret`)).toMatchObject({
      referrer: "",
    });
  });

  it("keeps an external referrer", () => {
    expect(redact("/", "https://www.google.com/")).toMatchObject({
      referrer: "https://www.google.com/",
    });
  });

  it("cancels the send for a URL it cannot read", () => {
    expect(redact("https://")).toBe(false);
  });
});
