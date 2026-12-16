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
      { endpointId: "endpoint_1", apiV1Enabled: true },
      world.db,
      world.mail,
    );

    expect(result).toEqual({ sent: true, delivered: 2, failed: 0 });
    const body = world.sent[0]?.body ?? "";
    expect(body).toContain("https://hooks.acme.test/faster-fixes");
    expect(body).toContain("Support desk");
    expect(body).toContain("/integrations/webhooks/endpoint_1");
    expect(body).toContain("after 5 days of failed");
  });

  it("says that payload version 1 has ended, without blaming failures nor inviting to enable it, while v1 is off", async () => {
    const world = fakeWebhookEndpointEmailWorld({
      disabledAt: new Date(),
      disabledCause: "faster_fixes",
      payloadVersion: 1,
    });

    await sendWebhookEndpointDisabledEmail(
      { endpointId: "endpoint_1", apiV1Enabled: false },
      world.db,
      world.mail,
    );

    const body = world.sent[0]?.body ?? "";
    expect(body).toContain("payload version");
    expect(body).toContain("has ended");
    expect(body).toContain("create a version 2 endpoint");
    expect(body).not.toContain("failed");
    expect(body).not.toContain("enable the endpoint");
  });

  it("keeps the failures wording for a version 2 endpoint while v1 is off", async () => {
    const world = fakeWebhookEndpointEmailWorld({
      disabledAt: new Date(),
      disabledCause: "faster_fixes",
      payloadVersion: 2,
    });

    await sendWebhookEndpointDisabledEmail(
      { endpointId: "endpoint_1", apiV1Enabled: false },
      world.db,
      world.mail,
    );

    expect(world.sent[0]?.body ?? "").toContain("after 5 days of failed");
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
