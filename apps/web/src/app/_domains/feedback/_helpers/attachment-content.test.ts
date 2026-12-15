import { describe, expect, it } from "vitest";

import { attachmentContentMatches } from "./attachment-content";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(
    parts.flatMap((part) =>
      typeof part === "string" ? [...Buffer.from(part)] : part,
    ),
  );

const PNG = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "rest");
const JPEG = bytes([0xff, 0xd8, 0xff, 0xe0], "rest");
const WEBP = bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 ");
const GIF = bytes("GIF89a", [1, 0]);
const PDF = bytes("%PDF-1.7\n");
const ZIP = bytes([0x50, 0x4b, 0x03, 0x04], "word/");
const DOCX =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const check = (
  type: Parameters<typeof attachmentContentMatches>[0],
  sample: Uint8Array,
) => attachmentContentMatches(type, sample, sample.length);

describe("attachmentContentMatches", () => {
  it.each([
    ["image/png", PNG],
    ["image/jpeg", JPEG],
    ["image/webp", WEBP],
    ["image/gif", GIF],
    ["image/gif", bytes("GIF87a")],
    ["application/pdf", PDF],
    [DOCX, ZIP],
    ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ZIP],
  ] as const)("accepts the signature of %s", (type, sample) => {
    expect(check(type, sample)).toBe(true);
  });

  it("refuses a file whose signature is another type's", () => {
    expect(check("image/png", JPEG)).toBe(false);
    expect(check("application/pdf", ZIP)).toBe(false);
    expect(check(DOCX, PDF)).toBe(false);
    expect(check("image/webp", bytes("RIFF", [0, 0, 0, 0], "WAVE"))).toBe(
      false,
    );
    // A renamed Windows executable.
    expect(check("image/jpeg", bytes("MZ", [0x90, 0]))).toBe(false);
  });

  it("accepts UTF-8 text for the text types", () => {
    expect(check("text/plain", bytes("Déjà vu, line 1\nline 2\n"))).toBe(true);
    expect(check("text/csv", bytes("a,b\n1,2\n"))).toBe(true);
    expect(check("application/json", bytes('{"ok":true}'))).toBe(true);
  });

  it("refuses text with a NUL, invalid UTF-8, or a binary signature", () => {
    expect(check("text/plain", bytes("abc", [0], "def"))).toBe(false);
    expect(check("text/plain", bytes([0xc3, 0x28]))).toBe(false);
    expect(check("text/plain", PDF)).toBe(false);
    expect(check("application/json", PNG)).toBe(false);
  });

  it("accepts a character cut in two at the end of a sample of a larger file, not at the end of the whole file", () => {
    const cut = bytes("caf", [0xc3]);
    expect(attachmentContentMatches("text/plain", cut, 10_000)).toBe(true);
    expect(attachmentContentMatches("text/plain", cut, cut.length)).toBe(false);
  });
});
