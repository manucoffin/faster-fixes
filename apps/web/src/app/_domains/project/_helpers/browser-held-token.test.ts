import { describe, expect, it } from "vitest";
import {
  isBrowserHeldToken,
  isWellFormedBrowserSecret,
} from "./browser-held-token";

describe("isBrowserHeldToken", () => {
  it("holds for a Reviewer from an Open origin nobody gave a link", () => {
    expect(
      isBrowserHeldToken({ createdVia: "open_origin", tokenEncrypted: null }),
    ).toBe(true);
  });

  it("no longer holds once New link stored a token that can be rebuilt", () => {
    expect(
      isBrowserHeldToken({
        createdVia: "open_origin",
        tokenEncrypted: "v1:cipher",
      }),
    ).toBe(false);
  });

  it("never holds for a Reviewer a Member or a script brought", () => {
    expect(
      isBrowserHeldToken({ createdVia: "member", tokenEncrypted: null }),
    ).toBe(false);
    expect(
      isBrowserHeldToken({ createdVia: "api", tokenEncrypted: null }),
    ).toBe(false);
  });
});

describe("isWellFormedBrowserSecret", () => {
  it("accepts 48 hexadecimal characters", () => {
    expect(isWellFormedBrowserSecret("a1".repeat(24))).toBe(true);
    expect(isWellFormedBrowserSecret("A1".repeat(24))).toBe(true);
  });

  it("refuses another length or a character outside hexadecimal", () => {
    expect(isWellFormedBrowserSecret("a".repeat(47))).toBe(false);
    expect(isWellFormedBrowserSecret("a".repeat(49))).toBe(false);
    expect(isWellFormedBrowserSecret(`${"a".repeat(47)}g`)).toBe(false);
    expect(isWellFormedBrowserSecret("")).toBe(false);
  });
});
