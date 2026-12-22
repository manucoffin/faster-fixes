import { describe, expect, it } from "vitest";

import {
  fromLegacyFeedbackStatus,
  toLegacyFeedbackStatus,
} from "./legacy-feedback-status";

describe("the legacy Status words", () => {
  it("publish the Archived Status as closed", () => {
    expect(toLegacyFeedbackStatus("archived")).toBe("closed");
  });

  it("read closed as the Archived Status", () => {
    expect(fromLegacyFeedbackStatus("closed")).toBe("archived");
  });

  it("leave every other Status as it is, both ways", () => {
    for (const status of ["new", "in_progress", "resolved"] as const) {
      expect(toLegacyFeedbackStatus(status)).toBe(status);
      expect(fromLegacyFeedbackStatus(status)).toBe(status);
    }
  });
});
