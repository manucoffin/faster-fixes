import { describe, expect, it } from "vitest";

import { isBlogPostShown } from "./is-blog-post-shown";

describe("isBlogPostShown", () => {
  it("shows a published post everywhere", () => {
    expect(isBlogPostShown({}, "production")).toBe(true);
    expect(isBlogPostShown({ draft: false }, "production")).toBe(true);
  });

  it("shows a draft on the dev server only", () => {
    expect(isBlogPostShown({ draft: true }, "development")).toBe(true);
    expect(isBlogPostShown({ draft: true }, "production")).toBe(false);
    expect(isBlogPostShown({ draft: true }, "test")).toBe(false);
    expect(isBlogPostShown({ draft: true }, undefined)).toBe(false);
  });
});
