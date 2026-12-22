import { describe, expect, it } from "vitest";

import { toLegacyFeedbackDescription } from "./legacy-feedback-description";

describe("toLegacyFeedbackDescription", () => {
  it("publishes the Description as comment, in the same position", () => {
    const legacy = toLegacyFeedbackDescription({
      id: "f1",
      status: "new",
      description: "The logo jumps",
      pageUrl: null,
    });

    expect(JSON.stringify(legacy)).toBe(
      '{"id":"f1","status":"new","comment":"The logo jumps","pageUrl":null}',
    );
  });
});
