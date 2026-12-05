import { describe, expect, it } from "vitest";
import { getWebhookEndpointSummary } from "./get-webhook-endpoint-summary";

describe("getWebhookEndpointSummary", () => {
  it("names the types and every Project", () => {
    expect(
      getWebhookEndpointSummary({
        eventTypes: ["feedback.created", "feedback.status_changed"],
        coverage: { kind: "all" },
      }),
    ).toBe("feedback.created, feedback.status_changed · All projects");
  });

  it("names the Projects of a chosen list", () => {
    expect(
      getWebhookEndpointSummary({
        eventTypes: ["feedback.created"],
        coverage: {
          kind: "projects",
          projects: [
            { id: "p1", name: "Storefront" },
            { id: "p2", name: "Blog" },
          ],
        },
      }),
    ).toBe("feedback.created · Storefront, Blog");
  });

  it("says an endpoint covering nothing receives nothing", () => {
    expect(
      getWebhookEndpointSummary({
        eventTypes: ["feedback.created"],
        coverage: { kind: "none" },
      }),
    ).toBe("No projects selected. Receives nothing.");
  });
});
