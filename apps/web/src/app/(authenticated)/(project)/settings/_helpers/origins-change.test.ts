import { describe, expect, it } from "vitest";

import { hasOriginsChanged, listNewOpenOrigins } from "./origins-change";

describe("hasOriginsChanged", () => {
  it("ignores case and surrounding spaces", () => {
    expect(
      hasOriginsChanged(["staging.acme.com"], [" Staging.acme.com "]),
    ).toBe(false);
  });

  it("sees an entry removed, down to an empty list, added or reordered", () => {
    expect(hasOriginsChanged(["a.acme.com"], [])).toBe(true);
    expect(hasOriginsChanged([], ["a.acme.com"])).toBe(true);
    expect(
      hasOriginsChanged(
        ["a.acme.com", "b.acme.com"],
        ["b.acme.com", "a.acme.com"],
      ),
    ).toBe(true);
  });
});

describe("listNewOpenOrigins", () => {
  it("names each entry not already stored, once", () => {
    expect(
      listNewOpenOrigins(
        ["staging.acme.com"],
        ["staging.acme.com", "mysite-*.vercel.app", "MYSITE-*.vercel.app", " "],
      ),
    ).toEqual(["mysite-*.vercel.app"]);
  });

  it("names nothing when entries are only removed", () => {
    expect(
      listNewOpenOrigins(["a.acme.com", "b.acme.com"], ["b.acme.com"]),
    ).toEqual([]);
  });
});
