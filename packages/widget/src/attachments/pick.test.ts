import { DEFAULT_LABELS } from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

import {
  formatExtensionBadge,
  formatFileSize,
  pickAttachments,
} from "./pick.js";

const MB = 1_000_000;
const labels = DEFAULT_LABELS;
const file = (name: string, size = 1_000) => ({ name, size });

describe("pickAttachments", () => {
  it("accepts files of the closed list, with the type their extension declares", () => {
    const { accepted, refusal } = pickAttachments(
      [file("brief.pdf"), file("server.log"), file("Photo.JPG")],
      { taken: 0, labels },
    );

    expect(
      accepted.map(({ file, contentType }) => [file.name, contentType]),
    ).toEqual([
      ["brief.pdf", "application/pdf"],
      ["server.log", "text/plain"],
      ["Photo.JPG", "image/jpeg"],
    ]);
    expect(refusal).toBeNull();
  });

  it("refuses a type outside the list and keeps the other files of the pick", () => {
    const { accepted, refusal } = pickAttachments(
      [file("logo.svg"), file("brief.pdf")],
      { taken: 0, labels },
    );

    expect(accepted.map(({ file }) => file.name)).toEqual(["brief.pdf"]);
    expect(refusal).toBe(
      "logo.svg was not added. This file type is not supported.",
    );
  });

  it("refuses a file other than an image above 4 MB with the limit", () => {
    const { accepted, refusal } = pickAttachments(
      [file("export.csv", 4 * MB + 1)],
      { taken: 0, labels },
    );

    expect(accepted).toEqual([]);
    expect(refusal).toBe(
      "export.csv was not added. Files other than images must be 4 MB or less.",
    );
  });

  it("takes a file of exactly 4 MB", () => {
    const { accepted } = pickAttachments([file("export.csv", 4 * MB)], {
      taken: 0,
      labels,
    });

    expect(accepted).toHaveLength(1);
  });

  it("cannot add an image above 4 MB yet", () => {
    const { accepted, refusal } = pickAttachments([file("photo.jpg", 9 * MB)], {
      taken: 0,
      labels,
    });

    expect(accepted).toEqual([]);
    expect(refusal).toBe("photo.jpg could not be added.");
  });

  it("cannot add an empty file", () => {
    expect(
      pickAttachments([file("notes.txt", 0)], { taken: 0, labels }).refusal,
    ).toBe("notes.txt could not be added.");
  });

  it("refuses a sixth file, counting the chips already there", () => {
    const { accepted, refusal } = pickAttachments(
      [file("a.png"), file("b.png"), file("c.png")],
      { taken: 3, labels },
    );

    expect(accepted.map(({ file }) => file.name)).toEqual(["a.png", "b.png"]);
    expect(refusal).toBe("You can attach up to 5 files.");
  });

  it("does not count a refused file against the five", () => {
    const { accepted } = pickAttachments([file("setup.exe"), file("a.png")], {
      taken: 4,
      labels,
    });

    expect(accepted.map(({ file }) => file.name)).toEqual(["a.png"]);
  });

  it("gives the sentence of the last file refused in the pick", () => {
    const { refusal } = pickAttachments(
      [file("setup.exe"), file("brief.pdf"), file("export.csv", 5 * MB)],
      { taken: 0, labels },
    );

    expect(refusal).toBe(
      "export.csv was not added. Files other than images must be 4 MB or less.",
    );
  });

  it("words a refusal with the overridden labels", () => {
    const { refusal } = pickAttachments([file("setup.exe")], {
      taken: 0,
      labels: {
        ...labels,
        attachmentTypeRefused: (name) => `${name} : type non pris en charge.`,
      },
    });

    expect(refusal).toBe("setup.exe : type non pris en charge.");
  });
});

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
