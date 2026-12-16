import { createElement } from "react";
import { expect, it } from "vitest";

import { renderEmail } from "./render-email";
import { WebhookEndpointDisabledEmail } from "./templates/webhook-endpoint-disabled";

it("renders one template to an HTML body and a matching plain-text part", async () => {
  const { html, text } = await renderEmail(
    createElement(WebhookEndpointDisabledEmail, {
      endpointUrl: "https://example.com/hook",
      endpointLink: "https://app.example.com/webhooks/1",
      reason: "failures",
    }),
  );

  expect(html).toContain("<html");
  expect(html).toContain("A webhook endpoint was disabled");
  expect(text).not.toContain("<");
  expect(text).toContain("A webhook endpoint was disabled");
  expect(text).toContain("https://app.example.com/webhooks/1");
});
