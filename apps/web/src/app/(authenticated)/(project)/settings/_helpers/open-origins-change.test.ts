import { describe, expect, it } from "vitest";

import {
  hasOpenOriginsChanged,
  listNewOpenOrigins,
} from "./open-origins-change";

describe("hasOpenOriginsChanged", () => {
  it("leaves an untouched list unsent", () => {
    expect(
      hasOpenOriginsChanged(["staging.acme.com"], [" Staging.acme.com "]),
    ).toBe(false);
  });

  it("sends a list with an entry removed, added or reordered", () => {
    expect(hasOpenOriginsChanged(["a.acme.com"], [])).toBe(true);
    expect(hasOpenOriginsChanged([], ["a.acme.com"])).toBe(true);
    expect(
      hasOpenOriginsChanged(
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
