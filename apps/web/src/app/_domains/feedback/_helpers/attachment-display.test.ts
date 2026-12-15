import { describe, expect, it } from "vitest";

import {
  getAttachmentTypeLabel,
  isImageAttachment,
  splitAttachmentsForDisplay,
} from "./attachment-display";
import { ATTACHMENT_CONTENT_TYPES } from "./attachment-types";

describe("isImageAttachment", () => {
  it.each(["image/png", "image/jpeg", "image/webp", "image/gif"])(
    "previews %s",
    (contentType) => {
      expect(isImageAttachment({ contentType })).toBe(true);
    },
  );

  it.each(["application/pdf", "text/plain", "image/svg+xml"])(
    "does not preview %s",
    (contentType) => {
      expect(isImageAttachment({ contentType })).toBe(false);
    },
  );
});

describe("getAttachmentTypeLabel", () => {
  it("names every type of the closed list", () => {
    for (const contentType of ATTACHMENT_CONTENT_TYPES) {
      expect(getAttachmentTypeLabel({ contentType })).not.toBe("File");
    }
  });

  it("names a PDF and an Office document", () => {
    expect(getAttachmentTypeLabel({ contentType: "application/pdf" })).toBe(
      "PDF",
    );
    expect(
      getAttachmentTypeLabel({
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    ).toBe("Excel spreadsheet");
  });

  it("falls back to File for a type outside the list", () => {
    expect(getAttachmentTypeLabel({ contentType: "application/zip" })).toBe(
      "File",
    );
  });
});

describe("splitAttachmentsForDisplay", () => {
  it("puts the images apart from the other files, each in its order", () => {
    const pdf = { id: "a", contentType: "application/pdf" };
    const png = { id: "b", contentType: "image/png" };
    const log = { id: "c", contentType: "text/plain" };
    const gif = { id: "d", contentType: "image/gif" };

    expect(splitAttachmentsForDisplay([pdf, png, log, gif])).toEqual({
      images: [png, gif],
      files: [pdf, log],
    });
  });
});
