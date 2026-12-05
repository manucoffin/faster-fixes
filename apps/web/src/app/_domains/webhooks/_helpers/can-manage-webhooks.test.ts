import { describe, expect, it } from "vitest";
import { canManageWebhooks } from "./can-manage-webhooks";

describe("canManageWebhooks", () => {
  it.each(["owner", "admin"])("lets an %s manage webhooks", (role) => {
    expect(canManageWebhooks(role)).toBe(true);
  });

  it.each(["member", "", null, undefined])("refuses %s", (role) => {
    expect(canManageWebhooks(role)).toBe(false);
  });
});
