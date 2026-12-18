import { describe, expect, it } from "vitest";

import { resolveProjectOrigins } from "./open-origins";
import { OriginsRefusedError } from "./origins-refused-error";

function resolveExtraOrigins(domain: string, entries: string[]) {
  return resolveProjectOrigins({ domain, extraOrigins: entries }).extraOrigins;
}

function refusalsOf(domain: string, entries: string[]) {
  try {
    resolveExtraOrigins(domain, entries);
  } catch (error) {
    if (error instanceof OriginsRefusedError) {
      return error.refusals.map(({ field, ...refusal }) => {
        expect(field).toBe("extraOrigins");
        return refusal;
      });
    }
    throw error;
  }
  throw new Error("The Extra origins were accepted.");
}

describe("resolveExtraOrigins", () => {
  it("normalises each entry like the domain", () => {
    expect(
      resolveExtraOrigins("acme.com", [
        "https://www.Staging-Agency.com:8443/review?x=1",
        "acme-preview.vercel.app/",
      ]),
    ).toEqual(["staging-agency.com", "acme-preview.vercel.app"]);
  });

  it("accepts an empty list", () => {
    expect(resolveExtraOrigins("acme.com", [])).toEqual([]);
  });

  it("drops duplicates in the order written, before counting to the ceiling", () => {
    expect(
      resolveExtraOrigins("acme.com", [
        "b.agency.com",
        "a.agency.com",
        "https://B.agency.com",
        "c.agency.com",
        "a.agency.com",
      ]),
    ).toEqual(["b.agency.com", "a.agency.com", "c.agency.com"]);
  });

  it("accepts an entry covered by another Extra origin", () => {
    expect(
      resolveExtraOrigins("acme.com", ["agency.com", "staging.agency.com"]),
    ).toEqual(["agency.com", "staging.agency.com"]);
  });

  it.each([
    ["a single label", "intranet"],
    ["localhost", "localhost"],
    ["an IP address", "192.168.1.10"],
    ["blank text", "  "],
    ["two `*`", "*-*.mysite.pages.dev"],
    ["a `*` that leaves an empty edge to a label", "-*.vercel.app"],
  ])("refuses %s as invalid_host", (_case, entry) => {
    expect(refusalsOf("acme.com", [entry])).toEqual([
      { index: 0, entry, reason: "invalid_host" },
    ]);
  });

  it.each([
    "mysite-*.vercel.app",
    "*-myteam.vercel.app",
    "mysite-*-myteam.vercel.app",
    "*.mysite.pages.dev",
    "*.staging-agency.com",
    "staging-*.agency.co.uk",
    "*.mysite.netlify.app",
  ])("accepts the pattern %s", (entry) => {
    expect(resolveExtraOrigins("acme.com", [entry])).toEqual([entry]);
  });

  it("normalises a pasted URL holding a `*` like any other entry", () => {
    expect(
      resolveExtraOrigins("acme.com", [
        "https://www.MySite-*.Vercel.app:443/preview?x=1#top",
      ]),
    ).toEqual(["mysite-*.vercel.app"]);
  });

  it.each([
    ["the label under a private suffix", "*.vercel.app"],
    ["the label under a public suffix", "*.com"],
    ["the label under a two-label suffix", "*.co.uk"],
    ["the public suffix", "mysite.*"],
    ["a label of the public suffix", "mysite.*.uk"],
    ["a private suffix", "mysite.*.app"],
  ])("refuses a `*` in %s as wildcard_too_broad", (_case, entry) => {
    expect(refusalsOf("acme.com", [entry])).toEqual([
      { index: 0, entry, reason: "wildcard_too_broad" },
    ]);
  });

  it("refuses a pattern whose every match is a subdomain of the domain", () => {
    expect(
      refusalsOf("acme.com", ["*.acme.com", "preview-*.app.acme.com"]),
    ).toEqual([
      { index: 0, entry: "*.acme.com", reason: "covered_by_domain" },
      {
        index: 1,
        entry: "preview-*.app.acme.com",
        reason: "covered_by_domain",
      },
    ]);
  });

  it("accepts a pattern that also matches hosts outside the domain", () => {
    expect(resolveExtraOrigins("acme.com", ["acm*.com", "*acme.com"])).toEqual([
      "acm*.com",
      "*acme.com",
    ]);
  });

  it("accepts a host a pattern of the list already covers", () => {
    expect(
      resolveExtraOrigins("acme.com", [
        "mysite-*.vercel.app",
        "mysite-preview.vercel.app",
      ]),
    ).toEqual(["mysite-*.vercel.app", "mysite-preview.vercel.app"]);
  });

  it.each(["acme.com", "www.acme.com", "staging.acme.com", "a.b.acme.com"])(
    "refuses %s as covered_by_domain",
    (entry) => {
      expect(refusalsOf("acme.com", [entry])).toEqual([
        { index: 0, entry, reason: "covered_by_domain" },
      ]);
    },
  );

  it("refuses the first entry past three as too_big", () => {
    expect(
      refusalsOf("acme.com", [
        "a.agency.com",
        "b.agency.com",
        "c.agency.com",
        "d.agency.com",
        "e.agency.com",
      ]),
    ).toEqual([{ index: 3, entry: "d.agency.com", reason: "too_big" }]);
  });

  it("reports every faulty entry at once, at its index", () => {
    expect(
      refusalsOf("acme.com", [
        "not a host",
        "staging-agency.com",
        "app.acme.com",
      ]),
    ).toEqual([
      { index: 0, entry: "not a host", reason: "invalid_host" },
      { index: 2, entry: "app.acme.com", reason: "covered_by_domain" },
    ]);
  });

  it("accepts look-alikes of the domain, which the domain does not cover", () => {
    expect(
      resolveExtraOrigins("acme.com", ["evil-acme.com", "acme.com.evil.com"]),
    ).toEqual(["evil-acme.com", "acme.com.evil.com"]);
  });
});
