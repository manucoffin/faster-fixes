import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { proxy } from "./proxy";

const STOP_LINK = "https://app.test/stop/reviewer_1/secret_1";

describe("proxy", () => {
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
});
