import { describe, expect, it } from "vitest";
import { isAllowedOrigin, readRequestOrigin } from "./is-allowed-origin";

const project = { domain: "acme.com", extraOrigins: [] };

describe("isAllowedOrigin", () => {
  it("accepts the registered domain", () => {
    expect(isAllowedOrigin("https://acme.com", project)).toBe(true);
  });

  it("accepts the www form of the registered domain", () => {
    expect(isAllowedOrigin("https://www.acme.com", project)).toBe(true);
  });

  it("accepts any subdomain of the registered domain", () => {
    expect(isAllowedOrigin("https://staging.acme.com", project)).toBe(true);
    expect(isAllowedOrigin("https://preview.app.acme.com", project)).toBe(true);
  });

  it("ignores the scheme, the port and the path", () => {
    expect(isAllowedOrigin("http://acme.com:3000", project)).toBe(true);
    expect(isAllowedOrigin("https://acme.com/inbox", project)).toBe(true);
  });

  it("normalizes the registered domain the same way as the origin", () => {
    expect(
      isAllowedOrigin("https://acme.com", {
        domain: "https://www.ACME.com/",
        extraOrigins: [],
      }),
    ).toBe(true);
  });

  it("accepts a localhost origin on any port or scheme", () => {
    expect(isAllowedOrigin("http://localhost:5173", project)).toBe(true);
    expect(isAllowedOrigin("https://127.0.0.1:8080", project)).toBe(true);
  });

  // URL.hostname keeps the brackets of an IPv6 literal ("[::1]"), so the "::1"
  // entry of the localhost set never matches. Recorded as it stands: an IPv6
  // localhost origin is out of scope of the Extra origins spec.
  it("refuses an IPv6 localhost origin as it stands today", () => {
    expect(isAllowedOrigin("http://[::1]:3000", project)).toBe(false);
  });

  it("refuses a hostname that only ends with the localhost label", () => {
    expect(isAllowedOrigin("https://localhost.evil.com", project)).toBe(false);
  });

  it("refuses a suffix that is not a subdomain", () => {
    expect(isAllowedOrigin("https://evil-acme.com", project)).toBe(false);
    expect(isAllowedOrigin("https://notacme.com", project)).toBe(false);
  });

  it("refuses a registered domain used as a prefix of another domain", () => {
    expect(isAllowedOrigin("https://acme.com.evil.com", project)).toBe(false);
  });

  it("refuses an unrelated domain", () => {
    expect(isAllowedOrigin("https://evil.com", project)).toBe(false);
  });

  it("accepts a referer URL with a path and a query", () => {
    expect(isAllowedOrigin("https://app.acme.com/page?q=1", project)).toBe(
      true,
    );
  });

  it("refuses a missing URL", () => {
    expect(isAllowedOrigin(null, project)).toBe(false);
  });

  it("refuses when the origin or the registered domain cannot be normalized", () => {
    expect(isAllowedOrigin("not a url", project)).toBe(false);
    expect(
      isAllowedOrigin("https://acme.com", { domain: "", extraOrigins: [] }),
    ).toBe(false);
  });
});

describe("isAllowedOrigin on an Extra origin", () => {
  const withExtraOrigins = {
    domain: "acme.com",
    extraOrigins: ["staging-agency.com", "acme-preview.vercel.app"],
  };

  it("accepts an Extra origin, whatever the scheme and the port", () => {
    expect(
      isAllowedOrigin("https://staging-agency.com", withExtraOrigins),
    ).toBe(true);
    expect(
      isAllowedOrigin(
        "http://acme-preview.vercel.app:8080/page",
        withExtraOrigins,
      ),
    ).toBe(true);
  });

  it("accepts the www form of an Extra origin", () => {
    expect(
      isAllowedOrigin("https://www.staging-agency.com", withExtraOrigins),
    ).toBe(true);
  });

  it("keeps accepting the domain and its subdomains", () => {
    expect(isAllowedOrigin("https://app.acme.com", withExtraOrigins)).toBe(
      true,
    );
  });

  it("does not imply the subdomains of an Extra origin", () => {
    expect(
      isAllowedOrigin("https://client.staging-agency.com", withExtraOrigins),
    ).toBe(false);
  });

  it("refuses prefix and suffix look-alikes of an Extra origin", () => {
    expect(
      isAllowedOrigin("https://evil-staging-agency.com", withExtraOrigins),
    ).toBe(false);
    expect(
      isAllowedOrigin("https://staging-agency.com.evil.com", withExtraOrigins),
    ).toBe(false);
    expect(
      isAllowedOrigin(
        "https://acme-preview.vercel.app.evil.com",
        withExtraOrigins,
      ),
    ).toBe(false);
  });

  it("refuses a host that is neither the domain nor an Extra origin", () => {
    expect(
      isAllowedOrigin("https://other-preview.vercel.app", withExtraOrigins),
    ).toBe(false);
  });
});

describe("readRequestOrigin", () => {
  it("reads the origin header", () => {
    const headers = new Headers({
      origin: "https://acme.com",
      referer: "https://other.com/page",
    });
    expect(readRequestOrigin(headers)).toBe("https://acme.com");
  });

  it("falls back to the referer when no origin header is sent", () => {
    const headers = new Headers({ referer: "https://app.acme.com/page?q=1" });
    expect(readRequestOrigin(headers)).toBe("https://app.acme.com/page?q=1");
  });

  it("returns null when neither an origin nor a referer is sent", () => {
    expect(readRequestOrigin(new Headers())).toBeNull();
  });
});
