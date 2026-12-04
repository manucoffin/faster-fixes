import { describe, expect, it } from "vitest";

import {
  SIGNING_SECRET_OVERLAP_MS,
  SIGNING_SECRET_PREFIX,
  WEBHOOK_ENDPOINT_CEILING,
  WEBHOOK_ENDPOINT_DESCRIPTION_MAX_LENGTH,
  WEBHOOK_EVENT_ID_PREFIX,
  WEBHOOK_SCREENSHOT_URL_LIFE_SECONDS,
} from "./webhook-limits";

// The values ADR-0033 and the spec of #654 fix: a change here is a decision,
// not a refactor.
describe("webhook limits", () => {
  it("caps an Organization at 20 Webhook endpoints", () => {
    expect(WEBHOOK_ENDPOINT_CEILING).toBe(20);
  });

  it("keeps a replaced Signing secret valid for 24 hours", () => {
    expect(SIGNING_SECRET_OVERLAP_MS).toBe(24 * 60 * 60 * 1000);
  });

  it("prefixes a Signing secret the Standard Webhooks way", () => {
    expect(SIGNING_SECRET_PREFIX).toBe("whsec_");
  });

  it("bounds an endpoint description at 200 characters", () => {
    expect(WEBHOOK_ENDPOINT_DESCRIPTION_MAX_LENGTH).toBe(200);
  });

  it("signs a Webhook event's Screenshot URL for 7 days", () => {
    expect(WEBHOOK_SCREENSHOT_URL_LIFE_SECONDS).toBe(604_800);
  });

  it("prefixes a Webhook event id with evt_", () => {
    expect(WEBHOOK_EVENT_ID_PREFIX).toBe("evt_");
  });
});
