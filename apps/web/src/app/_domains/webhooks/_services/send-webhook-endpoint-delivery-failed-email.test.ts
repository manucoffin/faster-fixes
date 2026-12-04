import { describe, expect, it } from "vitest";

import { fakeWebhookEndpointEmailWorld } from "./_fake-webhook-endpoint-email-world";
import { sendWebhookEndpointDeliveryFailedEmail } from "./send-webhook-endpoint-delivery-failed-email";

const FAILING_SINCE = new Date("2026-12-01T10:00:00.000Z");

describe("sendWebhookEndpointDeliveryFailedEmail", () => {
  it("emails every owner and admin once, with the endpoint and its page", async () => {
    const world = fakeWebhookEndpointEmailWorld({
      failingSince: FAILING_SINCE,
    });

    const result = await sendWebhookEndpointDeliveryFailedEmail(
      { endpointId: "endpoint_1" },
      world.db,
      world.mail,
    );

    expect(result).toEqual({ sent: true, delivered: 2, failed: 0 });
    expect(world.sent.map((mail) => mail.to)).toEqual([
      "ada@acme.test",
      "grace@acme.test",
    ]);
    const body = world.sent[0]?.body ?? "";
    expect(body).toContain("https://hooks.acme.test/faster-fixes");
    expect(body).toContain("Support desk");
    expect(body).toContain("/integrations/webhooks/endpoint_1");
    // The streak start plus the 5 day window.
    expect(body).toContain("December 6, 2026");
    expect(world.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          organization: {
            select: {
              members: expect.objectContaining({
                where: { role: { in: ["owner", "admin"] } },
              }),
            },
          },
        }),
      }),
    );
  });

  it("sends nothing for an endpoint deleted since", async () => {
    const world = fakeWebhookEndpointEmailWorld(null);

    const result = await sendWebhookEndpointDeliveryFailedEmail(
      { endpointId: "endpoint_1" },
      world.db,
      world.mail,
    );

    expect(result).toEqual({ sent: false, reason: "endpoint_deleted" });
    expect(world.sent).toEqual([]);
  });

  it.each([
    ["a success ended the streak", { failingSince: null }],
    [
      "it was Disabled since",
      {
        failingSince: FAILING_SINCE,
        disabledAt: new Date(),
        disabledCause: "member",
      },
    ],
  ])("sends nothing once %s", async (_, endpoint) => {
    const world = fakeWebhookEndpointEmailWorld(endpoint);

    const result = await sendWebhookEndpointDeliveryFailedEmail(
      { endpointId: "endpoint_1" },
      world.db,
      world.mail,
    );

    expect(result).toEqual({ sent: false, reason: "not_failing" });
    expect(world.sent).toEqual([]);
  });

  it("raises when every send failed, so the function retries", async () => {
    const world = fakeWebhookEndpointEmailWorld({
      failingSince: FAILING_SINCE,
    });
    world.mail.emails.send = () => Promise.reject(new Error("mailer down"));

    await expect(
      sendWebhookEndpointDeliveryFailedEmail(
        { endpointId: "endpoint_1" },
        world.db,
        world.mail,
      ),
    ).rejects.toThrow("mailer down");
  });
});
