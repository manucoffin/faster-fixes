import { describe, expect, it } from "vitest";

import { generateWebhookEventId } from "./generate-webhook-event-id";

describe("generateWebhookEventId", () => {
  it("opens with evt_ and never with the test event prefix", () => {
    const id = generateWebhookEventId();
    expect(id).toMatch(/^evt_[0-9a-f]{32}$/);
    expect(id.startsWith("evt_test_")).toBe(false);
  });

  it("opens with evt_test_ for a test event", () => {
    expect(generateWebhookEventId({ isTest: true })).toMatch(
      /^evt_test_[0-9a-f]{32}$/,
    );
  });

  it("returns a different id each time", () => {
    const ids = new Set(
      Array.from({ length: 100 }, () => generateWebhookEventId()),
    );
    expect(ids.size).toBe(100);
  });
});
