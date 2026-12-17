import { URL_PARAM_FEEDBACK, withoutUrlParams } from "@fasterfixes/core";
import { describe, expect, it } from "vitest";
import { getFeedbackSiteLink } from "./feedback-site-link";

describe("getFeedbackSiteLink", () => {
  it.each([
    ["https://example.com", "https://example.com?ff_feedback=fb_1"],
    [
      "https://example.com/pricing?q=red%20shoes",
      "https://example.com/pricing?q=red%20shoes&ff_feedback=fb_1",
    ],
    [
      "https://example.com/?q=a+b#faq",
      "https://example.com/?q=a+b&ff_feedback=fb_1#faq",
    ],
    ["http://localhost:3000/?", "http://localhost:3000/?ff_feedback=fb_1"],
  ])("sets ff_feedback on %s", (pageUrl, expected) => {
    expect(getFeedbackSiteLink(pageUrl, "fb_1")).toBe(expected);
  });

  it("drops an ff_token so the link never carries the Reviewer token", () => {
    expect(
      getFeedbackSiteLink("https://example.com/?ff_token=rt_1&tab=2", "fb_1"),
    ).toBe("https://example.com/?tab=2&ff_feedback=fb_1");
  });

  it("replaces an ff_feedback already in the URL", () => {
    expect(
      getFeedbackSiteLink(
        "https://example.com/a?ff_feedback=old&x=%20#top",
        "fb_1",
      ),
    ).toBe("https://example.com/a?x=%20&ff_feedback=fb_1#top");
  });

  it.each(["javascript:alert(1)", "ftp://example.com/", "/pricing", ""])(
    "gives no link for %j",
    (pageUrl) => {
      expect(getFeedbackSiteLink(pageUrl, "fb_1")).toBeNull();
    },
  );

  // The web app builds the link, the Widget package strips it on arrival.
  it.each([
    "https://example.com/search?q=red%20shoes&tag=a&tag=b&empty=#results",
    "https://example.com/",
    "https://example.com/a?q=a+b",
  ])(
    "gives back the stored page URL %s once the Widget strips it",
    (pageUrl) => {
      const link = getFeedbackSiteLink(pageUrl, "fb_1")!;
      expect(withoutUrlParams(link, URL_PARAM_FEEDBACK)).toBe(pageUrl);
    },
  );
});
