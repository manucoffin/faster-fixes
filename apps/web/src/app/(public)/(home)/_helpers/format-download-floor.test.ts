import { describe, expect, it } from "vitest";
import { formatDownloadFloor } from "./format-download-floor";

describe("formatDownloadFloor", () => {
  it("rounds down to the nearest 5,000", () => {
    expect(formatDownloadFloor(39_604)).toBe("35,000+");
    expect(formatDownloadFloor(40_000)).toBe("40,000+");
  });

  it("falls back when npm gave no figure", () => {
    expect(formatDownloadFloor(null)).toBe("35,000+");
  });

  it("falls back when the figure is too small to round", () => {
    expect(formatDownloadFloor(1200)).toBe("35,000+");
  });
});
