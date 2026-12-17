import { describe, expect, it } from "vitest";

import { isInsideAllowedOrigins, resolveProjectOrigins } from "./open-origins";
import { OriginsRefusedError } from "./origins-refused-error";

function inside(
  openOrigin: string,
  extraOrigins: string[] = [],
  domain = "acme.com",
) {
  return isInsideAllowedOrigins(openOrigin, { domain, extraOrigins });
}

function refusalsOf(input: Parameters<typeof resolveProjectOrigins>[0]) {
  try {
    resolveProjectOrigins(input);
  } catch (error) {
    if (error instanceof OriginsRefusedError) return error.refusals;
    throw error;
  }
  throw new Error("The origins were accepted.");
}

describe("isInsideAllowedOrigins, in the domain", () => {
  it.each([
    ["the domain itself", "acme.com"],
    ["a subdomain", "staging.acme.com"],
    ["a deeper subdomain", "pr-12.preview.acme.com"],
    ["a pattern of subdomains", "*.acme.com"],
    ["a pattern inside a subdomain", "pr-*.preview.acme.com"],
  ])("holds %s", (_case, entry) => {
    expect(inside(entry)).toBe(true);
  });

  it.each([
    ["a look-alike", "evil-acme.com"],
    ["a host that only ends like the domain", "notacme.com"],
    ["the domain under another one", "acme.com.evil.com"],
    ["a pattern whose `*` reaches before the domain's dot", "*acme.com"],
    ["a pattern with the domain in its `*` label", "acme*.com"],
  ])("does not hold %s", (_case, entry) => {
    expect(inside(entry)).toBe(false);
  });
});

describe("isInsideAllowedOrigins, in an Extra origin", () => {
  it("holds a host the Extra origin names", () => {
    expect(inside("staging-agency.com", ["staging-agency.com"])).toBe(true);
  });

  it("implies no subdomain of an exact Extra origin", () => {
    expect(inside("app.staging-agency.com", ["staging-agency.com"])).toBe(
      false,
    );
  });

  it("never holds a pattern in an exact host", () => {
    expect(inside("staging-*.com", ["staging-agency.com"])).toBe(false);
  });

  it("holds a host the pattern matches", () => {
    expect(inside("mysite-pr-12.vercel.app", ["mysite-*.vercel.app"])).toBe(
      true,
    );
  });

  it.each([
    ["the pattern itself", "mysite-*.vercel.app"],
    ["a narrower prefix", "mysite-git-*.vercel.app"],
    ["a narrower suffix", "mysite-*-myteam.vercel.app"],
  ])("holds %s inside a pattern", (_case, entry) => {
    expect(inside(entry, ["mysite-*.vercel.app"])).toBe(true);
  });

  it.each([
    ["a wider pattern", "*.vercel.app"],
    ["a pattern dropping part of the prefix", "my*.vercel.app"],
    ["a pattern adding a dot before the `*`", "mysite-a.b*.vercel.app"],
    ["a subdomain of a match", "app.mysite-pr-12.vercel.app"],
    ["a pattern under a match", "*.mysite-pr-12.vercel.app"],
    ["a host the pattern does not match", "mysite.vercel.app"],
  ])("does not hold %s, since a `*` never crosses a dot", (_case, entry) => {
    expect(inside(entry, ["mysite-*.vercel.app"])).toBe(false);
  });

  it("holds a pattern in a pattern standing in another label", () => {
    expect(inside("pr-*.mysite.pages.dev", ["*.mysite.pages.dev"])).toBe(true);
    expect(inside("*.mysite.pages.dev", ["pr-*.mysite.pages.dev"])).toBe(false);
  });
});

describe("resolveProjectOrigins", () => {
  it("normalises each Open origin like an Extra origin, duplicates dropped in the order written", () => {
    expect(
      resolveProjectOrigins({
        domain: "acme.com",
        extraOrigins: ["mysite-*.vercel.app"],
        openOrigins: [
          "https://www.Mysite-Git-*.vercel.app:443/pr?x=1",
          "Staging.acme.com",
          "mysite-git-*.vercel.app",
        ],
      }),
    ).toEqual({
      extraOrigins: ["mysite-*.vercel.app"],
      openOrigins: ["mysite-git-*.vercel.app", "staging.acme.com"],
    });
  });

  it("leaves the Open origins unchecked when they are not given", () => {
    expect(
      resolveProjectOrigins({ domain: "acme.com", extraOrigins: [] }),
    ).toEqual({ extraOrigins: [], openOrigins: undefined });
  });

  it("refuses localhost, which is never open", () => {
    expect(
      refusalsOf({
        domain: "acme.com",
        extraOrigins: [],
        openOrigins: ["localhost"],
      }),
    ).toEqual([
      {
        field: "openOrigins",
        index: 0,
        entry: "localhost",
        reason: "invalid_host",
      },
    ]);
  });

  it("reports every faulty entry of both lists at once, at its index", () => {
    expect(
      refusalsOf({
        domain: "acme.com",
        extraOrigins: ["app.acme.com", "staging-agency.com"],
        openOrigins: ["a*b*.acme.com", "staging-agency.com", "elsewhere.com"],
      }),
    ).toEqual([
      {
        field: "extraOrigins",
        index: 0,
        entry: "app.acme.com",
        reason: "covered_by_domain",
      },
      {
        field: "openOrigins",
        index: 0,
        entry: "a*b*.acme.com",
        reason: "invalid_host",
      },
      {
        field: "openOrigins",
        index: 2,
        entry: "elsewhere.com",
        reason: "outside_allowed_origins",
      },
    ]);
  });

  it("applies no stricter rule to a wide pattern inside the Allowed origins", () => {
    expect(
      resolveProjectOrigins({
        domain: "acme.com",
        extraOrigins: [],
        openOrigins: ["*.acme.com"],
      }).openOrigins,
    ).toEqual(["*.acme.com"]);
  });
});
