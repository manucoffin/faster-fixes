import { describe, expect, it } from "vitest";

import { formatExtensionBadge, formatFileSize } from "./attachment-format.js";

describe("formatFileSize", () => {
  it.each([
    [512, "512 B"],
    [84_200, "84 KB"],
    [999_499, "999 KB"],
    [999_500, "1.0 MB"],
    [3_240_000, "3.2 MB"],
    [9_200_000, "9.2 MB"],
  ])("formats %i bytes as %s", (bytes, text) => {
    expect(formatFileSize(bytes)).toBe(text);
  });
});

describe("formatExtensionBadge", () => {
  it.each([
    ["brief.pdf", "PDF"],
    ["deck.pptx", "PPTX"],
    ["export.v2.json", "JSON"],
  ])("shows %s as %s", (name, badge) => {
    expect(formatExtensionBadge(name)).toBe(badge);
  });
});
