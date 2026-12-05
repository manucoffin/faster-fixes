import { describe, expect, it } from "vitest";
import { getWebhookEndpointUrlRefusalMessage } from "./get-webhook-endpoint-url-refusal-message";

describe("getWebhookEndpointUrlRefusalMessage", () => {
  it.each([
    ["invalid", "Enter a valid URL."],
    ["httpsRequired", "Use an HTTPS URL."],
    [
      "credentials",
      "Remove the username and password from the URL. Requests are signed instead.",
    ],
    [
      "privateAddress",
      "This URL points to a private or reserved address. Use a publicly reachable URL.",
    ],
  ] as const)("says %s on the cloud", (reason, message) => {
    expect(getWebhookEndpointUrlRefusalMessage(reason, { isCloud: true })).toBe(
      message,
    );
  });

  it("names WEBHOOK_ALLOWED_IP_RANGES for a private address on self-hosted", () => {
    expect(
      getWebhookEndpointUrlRefusalMessage("privateAddress", { isCloud: false }),
    ).toBe(
      "This URL points to a private or reserved address. Use a publicly reachable URL. An administrator can allow private ranges with WEBHOOK_ALLOWED_IP_RANGES.",
    );
  });

  it("adds nothing to the other reasons on self-hosted", () => {
    expect(
      getWebhookEndpointUrlRefusalMessage("credentials", { isCloud: false }),
    ).toBe(
      "Remove the username and password from the URL. Requests are signed instead.",
    );
  });
});
