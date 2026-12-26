import { describe, expect, it } from "vitest";

import {
  isInPayloadVersionCatalogue,
  WebhookEventTypeEnum,
} from "./webhook-event-type";

describe("WebhookEventTypeEnum", () => {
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
