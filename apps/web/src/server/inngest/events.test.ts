import { describe, expect, it } from "vitest";
import {
  webhookEndpointDeliveryFailedEvent,
  webhookEndpointDisabledEvent,
} from "./events";

describe("the Webhook endpoint health events", () => {
  it.each([webhookEndpointDeliveryFailedEvent, webhookEndpointDisabledEvent])(
    "$name carries the endpoint id",
    (event) => {
      expect(event.schema.parse({ endpointId: "endpoint_1" })).toEqual({
        endpointId: "endpoint_1",
      });
      expect(() => event.schema.parse({})).toThrow();
    },
  );

  it("are two distinct internal events", () => {
    expect(webhookEndpointDeliveryFailedEvent.name).not.toBe(
      webhookEndpointDisabledEvent.name,
    );
  });
});
