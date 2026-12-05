import { describe, expect, it } from "vitest";
import { isWebhookEventPayloadDeleted } from "./is-webhook-event-payload-deleted";

const realEvent = {
  publicId: "evt_abc",
  payload: { id: "evt_abc" },
  feedbackId: "feedback_1",
  projectId: "project_1",
};

describe("isWebhookEventPayloadDeleted", () => {
  it("keeps a real event with its snapshot, Feedback and Project", () => {
    expect(isWebhookEventPayloadDeleted(realEvent)).toBe(false);
  });

  it("reports an event with no snapshot", () => {
    expect(isWebhookEventPayloadDeleted({ ...realEvent, payload: null })).toBe(
      true,
    );
  });

  it.each([
    ["Feedback", { feedbackId: null }],
    ["Project", { projectId: null }],
  ])("reports a real event whose %s reference is gone", (_, gone) => {
    expect(isWebhookEventPayloadDeleted({ ...realEvent, ...gone })).toBe(true);
  });

  it("exempts a test event, which is about no Feedback", () => {
    expect(
      isWebhookEventPayloadDeleted({
        publicId: "evt_test_abc",
        payload: { id: "evt_test_abc" },
        feedbackId: null,
        projectId: null,
      }),
    ).toBe(false);
  });

  it("reports a test event with no snapshot", () => {
    expect(
      isWebhookEventPayloadDeleted({
        publicId: "evt_test_abc",
        payload: null,
        feedbackId: null,
        projectId: null,
      }),
    ).toBe(true);
  });
});
