import { describe, expect, it } from "vitest";

import { hasApiTokenScope } from "./has-api-token-scope";

describe("hasApiTokenScope", () => {
  it("accepts a scope the token holds", () => {
    expect(hasApiTokenScope(["feedbacks:read"], "feedbacks:read")).toBe(true);
  });

  it("refuses a scope the token does not hold", () => {
    expect(hasApiTokenScope(["feedbacks:read"], "feedbacks:write")).toBe(false);
  });

  it("lets `feedbacks:write` satisfy both legacy write scopes", () => {
    expect(hasApiTokenScope(["feedbacks:write"], "feedbacks:create")).toBe(
      true,
    );
    expect(
      hasApiTokenScope(["feedbacks:write"], "feedbacks:update_status"),
    ).toBe(true);
  });

  it("never lets a legacy scope satisfy `feedbacks:write`", () => {
    expect(
      hasApiTokenScope(
        ["feedbacks:create", "feedbacks:update_status"],
        "feedbacks:write",
      ),
    ).toBe(false);
  });

  it("does not let `write` imply `read`", () => {
    expect(hasApiTokenScope(["feedbacks:write"], "feedbacks:read")).toBe(false);
  });
});
