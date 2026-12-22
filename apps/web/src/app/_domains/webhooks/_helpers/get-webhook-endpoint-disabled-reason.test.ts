import { describe, expect, it } from "vitest";

import { getWebhookEndpointDisabledReason } from "./get-webhook-endpoint-disabled-reason";

describe("getWebhookEndpointDisabledReason", () => {
  it.each([
    ["member", 1, false, "member"],
    ["member", 2, true, "member"],
    ["faster_fixes", 1, false, "payload_version_ended"],
    ["faster_fixes", 1, true, "failures"],
    ["faster_fixes", 2, false, "failures"],
    ["faster_fixes", 2, true, "failures"],
  ] as const)(
    "reads cause %s on version %i with the switch on: %s as %s",
    (disabledCause, payloadVersion, apiV1Enabled, reason) => {
      expect(
        getWebhookEndpointDisabledReason(
          { disabledCause, payloadVersion },
          apiV1Enabled,
        ),
      ).toBe(reason);
    },
  );
});
