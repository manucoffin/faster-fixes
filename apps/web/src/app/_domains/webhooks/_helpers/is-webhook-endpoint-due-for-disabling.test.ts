import { describe, expect, it } from "vitest";

import { isWebhookEndpointDueForDisabling } from "./is-webhook-endpoint-due-for-disabling";

const DAY = 24 * 60 * 60 * 1000;
const failingSince = new Date("2026-12-04T10:00:00Z");
const after = (ms: number) => new Date(failingSince.getTime() + ms);

describe("isWebhookEndpointDueForDisabling", () => {
  it("is false just before 5 days of failures", () => {
    expect(
      isWebhookEndpointDueForDisabling(failingSince, after(5 * DAY - 1)),
    ).toBe(false);
  });

  it("is true at 5 days of failures", () => {
    expect(isWebhookEndpointDueForDisabling(failingSince, after(5 * DAY))).toBe(
      true,
    );
  });

  it("is true after 5 days of failures", () => {
    expect(isWebhookEndpointDueForDisabling(failingSince, after(9 * DAY))).toBe(
      true,
    );
  });

  it("is false with no failure streak", () => {
    expect(isWebhookEndpointDueForDisabling(null, after(9 * DAY))).toBe(false);
  });
});
