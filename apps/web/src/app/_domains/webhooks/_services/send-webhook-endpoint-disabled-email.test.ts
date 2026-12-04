import { describe, expect, it } from "vitest";

import { fakeWebhookEndpointEmailWorld } from "./_fake-webhook-endpoint-email-world";
import { sendWebhookEndpointDisabledEmail } from "./send-webhook-endpoint-disabled-email";

describe("sendWebhookEndpointDisabledEmail", () => {
  it("emails every owner and admin, with the endpoint and its page", async () => {
    const world = fakeWebhookEndpointEmailWorld({
      disabledAt: new Date(),
      disabledCause: "faster_fixes",
      failingSince: new Date("2026-12-01T10:00:00.000Z"),
    });

    const result = await sendWebhookEndpointDisabledEmail(
      { endpointId: "endpoint_1" },
      world.db,
      world.mail,
    );

    expect(result).toEqual({ sent: true, delivered: 2, failed: 0 });
    const body = world.sent[0]?.body ?? "";
    expect(body).toContain("https://hooks.acme.test/faster-fixes");
    expect(body).toContain("Support desk");
    expect(body).toContain("/integrations/webhooks/endpoint_1");
  });

  it("sends nothing for an endpoint deleted since", async () => {
    const world = fakeWebhookEndpointEmailWorld(null);

    const result = await sendWebhookEndpointDisabledEmail(
      { endpointId: "endpoint_1" },
      world.db,
      world.mail,
    );

    expect(result).toEqual({ sent: false, reason: "endpoint_deleted" });
    expect(world.sent).toEqual([]);
  });

  it.each([
    ["enabled again", { disabledAt: null, disabledCause: null }],
    [
      "Disabled by a Member",
      { disabledAt: new Date(), disabledCause: "member" },
    ],
  ])("sends nothing for an endpoint %s since", async (_, endpoint) => {
    const world = fakeWebhookEndpointEmailWorld(endpoint);

    const result = await sendWebhookEndpointDisabledEmail(
      { endpointId: "endpoint_1" },
      world.db,
      world.mail,
    );

    expect(result).toEqual({
      sent: false,
      reason: "not_disabled_by_faster_fixes",
    });
    expect(world.sent).toEqual([]);
  });
});
