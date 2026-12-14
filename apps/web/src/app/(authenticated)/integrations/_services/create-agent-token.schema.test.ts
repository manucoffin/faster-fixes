import { describe, expect, it } from "vitest";
import { CreateAgentTokenSchema } from "./create-agent-token.schema";

const valid = {
  organizationId: "org_1",
  name: "Claude Code",
  scopes: ["feedbacks:read"],
  expiry: "never",
};

describe("CreateAgentTokenSchema", () => {
  it("accepts one scope of each pair, and comments:reply", () => {
    const result = CreateAgentTokenSchema.safeParse({
      ...valid,
      scopes: [
        "feedbacks:write",
        "projects:read",
        "reviewers:write",
        "webhooks:read",
        "comments:write",
        "comments:reply",
      ],
    });

    expect(result.success).toBe(true);
  });

  it.each(["feedbacks:update_status", "feedbacks:create"])(
    "no longer offers the legacy %s",
    (scope) => {
      expect(
        CreateAgentTokenSchema.safeParse({ ...valid, scopes: [scope] }).success,
      ).toBe(false);
    },
  );

  it("refuses comments:reply without comments:write, on the scopes field", () => {
    const result = CreateAgentTokenSchema.safeParse({
      ...valid,
      scopes: ["comments:reply"],
    });

    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ["scopes"],
        message: "Replying to comments requires write access to comments.",
      }),
    ]);
  });

  it("refuses an expiry outside never, 30, 90 and 365 days", () => {
    expect(
      CreateAgentTokenSchema.safeParse({ ...valid, expiry: "7" }).success,
    ).toBe(false);
  });
});
