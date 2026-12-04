import { describe, expect, it } from "vitest";

import { getWebhookActionUnavailableReason } from "./get-webhook-action-unavailable-reason";

describe("getWebhookActionUnavailableReason", () => {
  it("is null when the Plan has webhooks and the key is set", () => {
    expect(
      getWebhookActionUnavailableReason({
        hasWebhooksFeature: true,
        isConfigured: true,
      }),
    ).toBeNull();
  });

  it("names the Plan first when both are missing", () => {
    expect(
      getWebhookActionUnavailableReason({
        hasWebhooksFeature: false,
        isConfigured: false,
      }),
    ).toBe("Webhooks are available on Pro and Agency.");
  });

  it("names the missing encryption key on a Plan with webhooks", () => {
    expect(
      getWebhookActionUnavailableReason({
        hasWebhooksFeature: true,
        isConfigured: false,
      }),
    ).toMatch(/WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY/);
  });
});
