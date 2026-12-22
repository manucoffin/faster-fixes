import { afterEach, describe, expect, it, vi } from "vitest";

import { STORAGE_KEY_TOKEN } from "../constants.js";
import { resolveReviewerToken } from "./token.js";
import { readUrlParam, withoutUrlParams } from "./url-param.js";

describe("withoutUrlParams", () => {
  it.each([
    [
      "keeps an encoded space as it is",
      "https://example.com/a?q=red%20shoes&ff_feedback=fb_1",
      "https://example.com/a?q=red%20shoes",
    ],
    [
      "removes the parameter first in the query",
      "https://example.com/?ff_feedback=fb_1&q=a+b&tab=2",
      "https://example.com/?q=a+b&tab=2",
    ],
    [
      "removes the parameter in the middle",
      "https://example.com/?a=1&ff_feedback=fb_1&b=%2F",
      "https://example.com/?a=1&b=%2F",
    ],
    [
      "drops the question mark when the parameter is alone",
      "https://example.com/pricing?ff_feedback=fb_1",
      "https://example.com/pricing",
    ],
    [
      "keeps repeated keys of other parameters",
      "https://example.com/?tag=a&tag=b&ff_feedback=fb_1&tag=c",
      "https://example.com/?tag=a&tag=b&tag=c",
    ],
    [
      "removes every occurrence of the parameter",
      "https://example.com/?ff_feedback=fb_1&a=1&ff_feedback=fb_2",
      "https://example.com/?a=1",
    ],
    [
      "keeps empty values of other parameters",
      "https://example.com/?empty=&flag&ff_feedback=fb_1",
      "https://example.com/?empty=&flag",
    ],
    [
      "removes the parameter with an empty value or none",
      "https://example.com/?a=1&ff_feedback=&ff_feedback",
      "https://example.com/?a=1",
    ],
    [
      "keeps the fragment",
      "https://example.com/?q=a%20b&ff_feedback=fb_1#faq?x=1",
      "https://example.com/?q=a%20b#faq?x=1",
    ],
    [
      "keeps the fragment when the parameter is alone",
      "https://example.com/?ff_feedback=fb_1#faq",
      "https://example.com/#faq",
    ],
    [
      "leaves a URL without the parameter untouched",
      "https://example.com/?q=a%20b&&x=1#ff_feedback=fb_1",
      "https://example.com/?q=a%20b&&x=1#ff_feedback=fb_1",
    ],
    [
      "does not take a longer name for the parameter",
      "https://example.com/?ff_feedback_x=1&xff_feedback=2",
      "https://example.com/?ff_feedback_x=1&xff_feedback=2",
    ],
  ])("%s", (_case, href, expected) => {
    expect(withoutUrlParams(href, "ff_feedback")).toBe(expected);
  });
});

describe("readUrlParam", () => {
  it("reads the first value, decoded", () => {
    expect(
      readUrlParam(
        "https://e.com/?ff_feedback=fb%5F1&ff_feedback=2",
        "ff_feedback",
      ),
    ).toBe("fb_1");
  });

  it("reads an empty value as empty and an absent one as null", () => {
    expect(readUrlParam("https://e.com/?ff_feedback=", "ff_feedback")).toBe("");
    expect(readUrlParam("https://e.com/?ff_feedback", "ff_feedback")).toBe("");
    expect(
      readUrlParam("https://e.com/#ff_feedback=1", "ff_feedback"),
    ).toBeNull();
  });

  it("keeps a malformed escape as written", () => {
    expect(readUrlParam("https://e.com/?ff_token=a%zz", "ff_token")).toBe(
      "a%zz",
    );
  });
});

describe("resolveReviewerToken", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubWindow(href: string) {
    const location = { href };
    const history = {
      state: { router: "home" } as unknown,
      replaceState(state: unknown, _unused: string, url: string) {
        history.state = state;
        location.href = url;
      },
    };
    const stored = new Map<string, string>();
    vi.stubGlobal("window", { location, history });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
    });
    return { location, history, stored };
  }

  it("strips the token and keeps the rest of the URL and the history state", () => {
    const { location, history, stored } = stubWindow(
      "https://example.com/?q=red%20shoes&ff_token=rt_1#faq",
    );

    expect(resolveReviewerToken()).toBe("rt_1");
    expect(location.href).toBe("https://example.com/?q=red%20shoes#faq");
    expect(history.state).toEqual({ router: "home" });
    expect(stored.get(STORAGE_KEY_TOKEN)).toBe("rt_1");
  });

  // Reading `localStorage` itself throws when the browser blocks site data.
  function blockStorage() {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("Access is denied.", "SecurityError");
      },
    });
  }

  it("finds no token when storage is blocked", () => {
    stubWindow("https://example.com/");
    blockStorage();

    expect(resolveReviewerToken()).toBeNull();
  });

  it("uses and strips the URL's token when storage is blocked", () => {
    const { location } = stubWindow("https://example.com/?ff_token=rt_1");
    blockStorage();

    expect(resolveReviewerToken()).toBe("rt_1");
    expect(location.href).toBe("https://example.com/");
  });
});
