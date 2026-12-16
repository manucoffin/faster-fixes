import { describe, expect, it } from "vitest";

import {
  getPayloadVersionEventTypes,
  isInPayloadVersionCatalogue,
  NEW_WEBHOOK_ENDPOINT_PAYLOAD_VERSION,
  WebhookEventTypeEnum,
} from "./webhook-event-type";

describe("WebhookEventTypeEnum", () => {
  it("holds the Webhook event types of the catalogue", () => {
    expect(WebhookEventTypeEnum.options).toEqual([
      "feedback.created",
      "feedback.status_changed",
      "feedback.updated",
      "comment.created",
    ]);
  });

  it.each(["all", "*", "comment.updated", "feedback/created"])(
    "refuses %s, which is not in the catalogue",
    (type) => {
      expect(WebhookEventTypeEnum.safeParse(type).success).toBe(false);
    },
  );
});

describe("isInPayloadVersionCatalogue", () => {
  it.each(["feedback.created", "feedback.status_changed"])(
    "sends %s to a version 1 endpoint",
    (type) => {
      expect(isInPayloadVersionCatalogue(1, type)).toBe(true);
    },
  );

  it.each([
    "feedback.created",
    "feedback.status_changed",
    "feedback.updated",
    "comment.created",
  ])("sends %s to a version 2 endpoint", (type) => {
    expect(isInPayloadVersionCatalogue(2, type)).toBe(true);
  });

  it.each([
    [1, "feedback.updated"],
    [1, "comment.created"],
    [2, "comment.updated"],
    [3, "feedback.created"],
  ])("sends nothing to a version %i endpoint for %s", (version, type) => {
    expect(isInPayloadVersionCatalogue(version, type)).toBe(false);
  });
});

describe("getPayloadVersionEventTypes", () => {
  it("offers a version 1 endpoint its two types", () => {
    expect(getPayloadVersionEventTypes(1)).toEqual([
      "feedback.created",
      "feedback.status_changed",
    ]);
  });

  it("offers a version 2 endpoint feedback.updated and comment.created as well", () => {
    expect(getPayloadVersionEventTypes(2)).toEqual([
      "feedback.created",
      "feedback.status_changed",
      "feedback.updated",
      "comment.created",
    ]);
  });

  it("offers nothing to a version with no catalogue", () => {
    expect(getPayloadVersionEventTypes(3)).toEqual([]);
  });
});

describe("NEW_WEBHOOK_ENDPOINT_PAYLOAD_VERSION", () => {
  it("is version 2", () => {
    expect(NEW_WEBHOOK_ENDPOINT_PAYLOAD_VERSION).toBe(2);
  });
});
