import { describe, expect, it } from "vitest";

import {
  ATTACHMENT_PICKER_ACCEPT,
  getAttachmentContentType,
  pickAttachments,
} from "./attachment-pick";

function file(name: string, size = 1000) {
  return { name, size };
}

describe("getAttachmentContentType", () => {
  it.each([
    ["shot.PNG", "image/png"],
    ["photo.jpeg", "image/jpeg"],
    ["server.log", "text/plain"],
    ["export.csv", "text/csv"],
    [
      "report.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
  ])("reads %s as %s", (name, contentType) => {
    expect(getAttachmentContentType(name)).toBe(contentType);
  });

  it.each(["logo.svg", "page.html", "bundle.zip", "macro.docm", "README"])(
    "finds no type of the closed list for %s",
    (name) => {
      expect(getAttachmentContentType(name)).toBeNull();
    },
  );
});

describe("ATTACHMENT_PICKER_ACCEPT", () => {
  it("restricts the picker to the extensions of the closed list", () => {
    expect(ATTACHMENT_PICKER_ACCEPT.split(",")).toEqual(
      expect.arrayContaining([".png", ".jpg", ".pdf", ".log", ".pptx"]),
    );
    expect(ATTACHMENT_PICKER_ACCEPT).not.toContain(".svg");
  });
});

describe("pickAttachments", () => {
  it("accepts every file of the list within the cap, with its type", () => {
    const { accepted, refusal } = pickAttachments(
      [file("brief.pdf"), file("logo.png")],
      { taken: 0 },
    );

    expect(accepted).toEqual([
      { file: file("brief.pdf"), contentType: "application/pdf" },
      { file: file("logo.png"), contentType: "image/png" },
    ]);
    expect(refusal).toBeNull();
  });

  it("refuses a type outside the list and keeps the other files of the pick", () => {
    const { accepted, refusal } = pickAttachments(
      [file("logo.svg"), file("brief.pdf")],
      { taken: 0 },
    );

    expect(accepted.map(({ file }) => file.name)).toEqual(["brief.pdf"]);
    expect(refusal).toBe("This file type is not supported.");
  });

  it("refuses a file over 25 MB, and accepts one of exactly 25 MB", () => {
    const { accepted, refusal } = pickAttachments(
      [file("big.pdf", 25_000_001), file("edge.pdf", 25_000_000)],
      { taken: 0 },
    );

    expect(accepted.map(({ file }) => file.name)).toEqual(["edge.pdf"]);
    expect(refusal).toBe("Files must be 25 MB or less.");
  });

  it("words the size cap of the surface", () => {
    expect(
      pickAttachments([file("big.pdf", 4_000_001)], {
        taken: 0,
        maxSize: 4_000_000,
      }).refusal,
    ).toBe("Files must be 4 MB or less.");
  });

  it("refuses an empty file", () => {
    expect(pickAttachments([file("empty.txt", 0)], { taken: 0 }).refusal).toBe(
      "This file type is not supported.",
    );
  });

  it("refuses a sixth file, counting those already added", () => {
    const { accepted, refusal } = pickAttachments(
      [file("a.png"), file("b.png"), file("c.png")],
      { taken: 3 },
    );

    expect(accepted.map(({ file }) => file.name)).toEqual(["a.png", "b.png"]);
    expect(refusal).toBe("You can attach up to 5 files.");
  });

  it("keeps the sentence of the last file refused", () => {
    expect(
      pickAttachments([file("logo.svg"), file("big.pdf", 30_000_000)], {
        taken: 0,
      }).refusal,
    ).toBe("Files must be 25 MB or less.");
  });
});
