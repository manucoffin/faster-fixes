import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { proxy } from "./proxy";

const STOP_LINK = "https://app.test/stop/reviewer_1/secret_1";

const appDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "app");

// URL paths of the pages of a route group. A dynamic segment keeps its folder
// name, which the proxy matches like any other value.
function listPagePaths(routeGroup: string) {
  return readdirSync(path.join(appDir, routeGroup), {
    recursive: true,
    encoding: "utf8",
  })
    .filter((file) => /^page\.(tsx|mdx)$/.test(path.basename(file)))
    .map((file) => {
      const segments = path
        .dirname(file)
        .split(path.sep)
        .filter((segment) => segment !== "." && !segment.startsWith("("));
      return `/${segments.join("/")}`;
    });
}

function getRedirect(pathname: string) {
  const url = new URL(pathname, "https://app.test");
  return proxy(new NextRequest(url)).headers.get("location");
}

describe("proxy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends a POST to a Stop link to its route handler", () => {
    const response = proxy(new NextRequest(STOP_LINK, { method: "POST" }));

    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "https://app.test/api/v1/stop-link/reviewer_1/secret_1",
    );
  });

  it("lets the Stop link page answer a GET", () => {
    const response = proxy(new NextRequest(STOP_LINK));

    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(response.headers.get("location")).toBeNull();
  });

  describe("marketing pages", () => {
    const marketingPaths = [
      ...listPagePaths("(public)"),
      ...listPagePaths("(docs)"),
    ];

    it("finds the marketing pages", () => {
      expect(marketingPaths).toEqual(
        expect.arrayContaining(["/", "/terms", "/vs/bugherd"]),
      );
    });

    it("redirects every one of them to the login on a self-hosted instance", () => {
      vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");

      const served = marketingPaths.filter(
        (pathname) => getRedirect(pathname) !== "https://app.test/login",
      );
      expect(served).toEqual([]);
    });

    it("serves every one of them on the cloud", () => {
      vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");

      const redirected = marketingPaths.filter((pathname) =>
        getRedirect(pathname),
      );
      expect(redirected).toEqual([]);
    });
  });

  it("serves every dashboard page on a self-hosted instance", () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const dashboardPaths = listPagePaths("(authenticated)");

    expect(dashboardPaths).toContain("/integrations");
    expect(dashboardPaths.filter((pathname) => getRedirect(pathname))).toEqual(
      [],
    );
  });
});
