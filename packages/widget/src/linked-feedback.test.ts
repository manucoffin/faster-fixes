import { afterEach, describe, expect, it, vi } from "vitest";

import {
  captureLinkedFeedback,
  takeLinkedFeedback,
} from "./linked-feedback.js";

function fakeWindow(href: string) {
  const location = { href };
  const history = {
    state: { router: "home" } as unknown,
    replaceState(state: unknown, _unused: string, url: string) {
      history.state = state;
      location.href = url;
    },
  };
  vi.stubGlobal("window", { location, history });
  return { location, history };
}

describe("linked Feedback", () => {
  afterEach(() => {
    takeLinkedFeedback();
    vi.unstubAllGlobals();
  });

  it("removes the parameter at once and keeps the rest of the URL", () => {
    const { location, history } = fakeWindow(
      "https://example.com/?q=red%20shoes&ff_feedback=fb_1&ff_token=rt_1#faq",
    );

    captureLinkedFeedback();

    // The Reviewer token is left for `resolveReviewerToken` to read.
    expect(location.href).toBe(
      "https://example.com/?q=red%20shoes&ff_token=rt_1#faq",
    );
    expect(history.state).toEqual({ router: "home" });
  });

  it("gives the id once", () => {
    fakeWindow("https://example.com/?ff_feedback=fb_1");
    captureLinkedFeedback();

    expect(takeLinkedFeedback()).toBe("fb_1");
    expect(takeLinkedFeedback()).toBeNull();
  });

  it("keeps the id across a second init on the same page load", () => {
    fakeWindow("https://example.com/?ff_feedback=fb_1");
    captureLinkedFeedback();
    // The double mount's second `init` finds the URL already cleaned.
    captureLinkedFeedback();

    expect(takeLinkedFeedback()).toBe("fb_1");
  });

  it("holds nothing for an empty value, and still removes it", () => {
    const { location } = fakeWindow("https://example.com/a?ff_feedback=");
    captureLinkedFeedback();

    expect(location.href).toBe("https://example.com/a");
    expect(takeLinkedFeedback()).toBeNull();
  });

  it("leaves a URL without the parameter alone", () => {
    const { location, history } = fakeWindow("https://example.com/?q=a+b");
    const replaceState = vi.spyOn(history, "replaceState");
    captureLinkedFeedback();

    expect(replaceState).not.toHaveBeenCalled();
    expect(location.href).toBe("https://example.com/?q=a+b");
    expect(takeLinkedFeedback()).toBeNull();
  });
});
