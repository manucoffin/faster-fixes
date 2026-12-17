import { afterEach, describe, expect, it, vi } from "vitest";

import {
  captureLinkedFeedback,
  decideLinkedSurface,
  hasLinkedFeedback,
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

    expect(hasLinkedFeedback()).toBe(true);
    expect(takeLinkedFeedback()).toBe("fb_1");
    expect(takeLinkedFeedback()).toBeNull();
    expect(hasLinkedFeedback()).toBe(false);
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

describe("what a linked Feedback opens", () => {
  const offered = { panelOffered: true };

  it("opens the panel for the Reviewer's own, with a Pin or without", () => {
    expect(
      decideLinkedSurface({ own: true }, { ...offered, hasPin: true }),
    ).toBe("panel");
    expect(
      decideLinkedSurface({ own: true }, { ...offered, hasPin: false }),
    ).toBe("panel");
  });

  it("opens the popover at the Pin of another Reviewer's", () => {
    expect(
      decideLinkedSurface({ own: false }, { ...offered, hasPin: true }),
    ).toBe("pin-popover");
  });

  it("opens the list and the popover beside it for another Reviewer's with no Pin", () => {
    expect(
      decideLinkedSurface({ own: false }, { ...offered, hasPin: false }),
    ).toBe("list-popover");
  });

  it("shows the neutral line for a Feedback not in the list", () => {
    expect(decideLinkedSurface(undefined, { ...offered, hasPin: false })).toBe(
      "unavailable",
    );
  });

  it("lets the popover stand in for the panel when it is not offered", () => {
    const notOffered = { panelOffered: false };
    expect(
      decideLinkedSurface({ own: true }, { ...notOffered, hasPin: true }),
    ).toBe("pin-popover");
    expect(
      decideLinkedSurface({ own: true }, { ...notOffered, hasPin: false }),
    ).toBe("list-popover");
  });

  it("keeps the popover for an item from a server older than `own`", () => {
    expect(decideLinkedSurface({}, { ...offered, hasPin: true })).toBe(
      "pin-popover",
    );
  });
});
