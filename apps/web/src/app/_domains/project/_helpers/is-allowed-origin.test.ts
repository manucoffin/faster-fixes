import { describe, expect, it } from "vitest";
import {
  isAllowedOrigin,
  isOnOpenOrigin,
  readRequestOrigin,
} from "./is-allowed-origin";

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

describe("isAllowedOrigin on an Extra origin holding a `*`", () => {
  const withPatterns = {
    domain: "acme.com",
    extraOrigins: ["mysite-*.vercel.app", "*.mysite.pages.dev"],
  };

  it.each([
    "https://mysite-git-main-myteam.vercel.app",
    "https://mysite-a.vercel.app",
    "http://mysite-pr-12.vercel.app:3000/review?x=1",
    "https://preview-12.mysite.pages.dev",
  ])("accepts %s, which the pattern matches", (url) => {
    expect(isAllowedOrigin(url, withPatterns)).toBe(true);
  });

  it("needs at least one character in place of the `*`", () => {
    expect(isAllowedOrigin("https://mysite-.vercel.app", withPatterns)).toBe(
      false,
    );
  });

  it("never lets the `*` cross a dot", () => {
    expect(isAllowedOrigin("https://mysite-a.b.vercel.app", withPatterns)).toBe(
      false,
    );
    expect(isAllowedOrigin("https://a.b.mysite.pages.dev", withPatterns)).toBe(
      false,
    );
  });

  it("refuses prefix and suffix look-alikes of a pattern", () => {
    expect(
      isAllowedOrigin("https://mysite-a.vercel.app.evil.com", withPatterns),
    ).toBe(false);
    expect(
      isAllowedOrigin("https://evil-mysite-a.vercel.app", withPatterns),
    ).toBe(false);
  });

  it("does not imply the subdomains of what a pattern matches", () => {
    expect(
      isAllowedOrigin("https://app.mysite-a.vercel.app", withPatterns),
    ).toBe(false);
  });

  it("tries a pattern on the host as sent, www. included", () => {
    expect(isAllowedOrigin("https://www.mysite.pages.dev", withPatterns)).toBe(
      true,
    );
    expect(
      isAllowedOrigin("https://www.mysite-a.vercel.app", withPatterns),
    ).toBe(true);
  });

  it("refuses the bare host under the `*`", () => {
    expect(isAllowedOrigin("https://mysite.pages.dev", withPatterns)).toBe(
      false,
    );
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

describe("isOnOpenOrigin", () => {
  const openProject = {
    domain: "acme.com",
    extraOrigins: ["acme-*.vercel.app"],
    openOrigins: ["staging.acme.com", "acme-git-*.vercel.app"],
  };

  it("holds on a host an Open origin names", () => {
    expect(isOnOpenOrigin("https://staging.acme.com/page", openProject)).toBe(
      true,
    );
  });

  it("ignores a leading www., as everywhere", () => {
    expect(isOnOpenOrigin("https://www.staging.acme.com", openProject)).toBe(
      true,
    );
  });

  it("holds on a host an Open origin pattern matches", () => {
    expect(
      isOnOpenOrigin("https://acme-git-fix-42.vercel.app", openProject),
    ).toBe(true);
  });

  it("does not hold on an Allowed origin no Open origin matches", () => {
    expect(isOnOpenOrigin("https://acme.com", openProject)).toBe(false);
    expect(isOnOpenOrigin("https://acme-pr-1.vercel.app", openProject)).toBe(
      false,
    );
  });

  it("does not imply the subdomains of an Open origin", () => {
    expect(isOnOpenOrigin("https://app.staging.acme.com", openProject)).toBe(
      false,
    );
  });

  it("lets no pattern cross a dot", () => {
    expect(isOnOpenOrigin("https://acme-git-a.b.vercel.app", openProject)).toBe(
      false,
    );
  });

  it("opens nothing through a stored entry outside the Allowed origins", () => {
    const outside = { ...openProject, extraOrigins: [] };
    expect(isOnOpenOrigin("https://acme-git-1.vercel.app", outside)).toBe(
      false,
    );
  });

  it("never holds on localhost", () => {
    expect(isOnOpenOrigin("http://localhost:3000", openProject)).toBe(false);
  });

  it("does not hold without a URL", () => {
    expect(isOnOpenOrigin(null, openProject)).toBe(false);
  });
});
