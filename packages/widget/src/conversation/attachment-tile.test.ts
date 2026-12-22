import type { FeedbackAttachment } from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

import { describeAttachmentTile } from "./attachment-tile.js";

function attachment(overrides: Partial<FeedbackAttachment>) {
  return {
    id: "att_1",
    filename: "mockup.png",
    contentType: "image/png",
    size: 84_200,
    url: "https://storage.example.com/mockup.png?signature=abc",
    ...overrides,
  };
}

describe("describeAttachmentTile", () => {
  it.each(["image/png", "image/jpeg", "image/webp", "image/gif"])(
    "shows a %s Attachment as its picture",
    (contentType) => {
      expect(describeAttachmentTile(attachment({ contentType }))).toEqual({
        kind: "image",
        src: "https://storage.example.com/mockup.png?signature=abc",
        extension: "PNG",
        name: "mockup.png",
        title: "mockup.png, 84 KB",
      });
    },
  );

  it.each([
    ["brief.pdf", "application/pdf", "PDF"],
    ["server.log", "text/plain", "LOG"],
    [
      "deck.pptx",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "PPTX",
    ],
  ])(
    "shows %s as its extension and name, downloaded",
    (filename, contentType, extension) => {
      expect(
        describeAttachmentTile(
          attachment({ filename, contentType, size: 3_240_000 }),
        ),
      ).toEqual({
        kind: "file",
        href: "https://storage.example.com/mockup.png?signature=abc",
        extension,
        name: filename,
        title: `${filename}, 3.2 MB`,
      });
    },
  );

  it("shows an image whose picture failed or was refused as its extension", () => {
    expect(describeAttachmentTile(attachment({}), true)).toMatchObject({
      kind: "file",
      extension: "PNG",
      name: "mockup.png",
    });
  });

  it("never shows a picture for an image type outside the closed list", () => {
    expect(
      describeAttachmentTile(
        attachment({ filename: "logo.svg", contentType: "image/svg+xml" }),
      ).kind,
    ).toBe("file");
  });
});
