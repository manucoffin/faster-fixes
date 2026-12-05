import { describe, expect, it } from "vitest";

import { getWebhookEndpointHealth } from "./get-webhook-endpoint-health";
import { WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS } from "./webhook-limits";

const NOW = new Date("2026-12-04T12:00:00Z");
const HOUR = 60 * 60 * 1000;
const before = (ms: number) => new Date(NOW.getTime() - ms);

describe("getWebhookEndpointHealth", () => {
  it("is Active with no streak and not Disabled", () => {
    expect(
      getWebhookEndpointHealth({ disabledAt: null, failingSince: null }, NOW),
    ).toEqual({ kind: "active" });
  });

  it("is Failing with its streak start and the date it becomes Disabled", () => {
    const failingSince = before(2 * HOUR);

    expect(
      getWebhookEndpointHealth({ disabledAt: null, failingSince }, NOW),
    ).toEqual({
      kind: "failing",
      since: failingSince,
      disablesAt: new Date(
        failingSince.getTime() + WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS,
      ),
      disablesAtNextFailure: false,
    });
  });

  it("is Disabled, never Failing, when Disabled during a streak", () => {
    expect(
      getWebhookEndpointHealth(
        { disabledAt: before(HOUR), failingSince: before(2 * HOUR) },
        NOW,
      ),
    ).toEqual({ kind: "disabled" });
  });

  it("is Disabled with no streak", () => {
    expect(
      getWebhookEndpointHealth(
        { disabledAt: before(HOUR), failingSince: null },
        NOW,
      ),
    ).toEqual({ kind: "disabled" });
  });

  it("says the next failed Attempt disables it once the date has passed", () => {
    const failingSince = before(WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS + HOUR);

    expect(
      getWebhookEndpointHealth({ disabledAt: null, failingSince }, NOW),
    ).toMatchObject({
      kind: "failing",
      since: failingSince,
      disablesAt: before(HOUR),
      disablesAtNextFailure: true,
    });
  });
});
