import { BadRequestError } from "@/server/errors/domain-errors";
import { WebhookEventTypeRefusedError } from "../_helpers/webhook-refusal-errors";
import { describe, expect, it } from "vitest";
import { requirePayloadVersionEventTypes } from "./require-payload-version-event-types";

describe("requirePayloadVersionEventTypes", () => {
  it.each([1, 2])("accepts the catalogue of version %i", (version) => {
    expect(() =>
      requirePayloadVersionEventTypes(version, [
        "feedback.created",
        "feedback.status_changed",
      ]),
    ).not.toThrow();
  });

  it("refuses a type outside the endpoint's version, naming it", () => {
    expect(() =>
      requirePayloadVersionEventTypes(1, [
        "feedback.created",
        "comment.created",
      ]),
    ).toThrow(
      new WebhookEventTypeRefusedError(
        1,
        "A version 1 endpoint does not receive comment.created.",
      ),
    );
  });

  it("refuses every type of a version with no catalogue", () => {
    expect(() =>
      requirePayloadVersionEventTypes(3, ["feedback.created"]),
    ).toThrow(BadRequestError);
  });
});
