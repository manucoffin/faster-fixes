import { describe, expect, it } from "vitest";

import {
  SIGNING_SECRET_OVERLAP_MS,
  SIGNING_SECRET_PREFIX,
  WEBHOOK_ENDPOINT_CEILING,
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
});
