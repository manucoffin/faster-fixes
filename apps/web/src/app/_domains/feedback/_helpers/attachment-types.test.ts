import {
  ATTACHMENT_EXTENSIONS_BY_TYPE as WIDGET_EXTENSIONS_BY_TYPE,
  ATTACHMENTS_PER_PARENT as WIDGET_ATTACHMENTS_PER_PARENT,
  REPLY_BODY_MAX_LENGTH,
  WIDGET_ATTACHMENT_MAX_SIZE as WIDGET_MAX_SIZE,
} from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

import {
  ATTACHMENT_CONTENT_TYPES,
  ATTACHMENT_EXTENSIONS_BY_TYPE,
  ATTACHMENTS_PER_PARENT,
  attachmentFileErrors,
  WIDGET_ATTACHMENT_MAX_SIZE,
} from "./attachment-types";
import { COMMENT_BODY_MAX_LENGTH } from "./comment-visibility";

const fields = (errors: ReturnType<typeof attachmentFileErrors>) =>
  errors.map(({ field, code }) => `${field}:${code}`);

describe("attachmentFileErrors", () => {
  it.each([
    ["brief.pdf", "application/pdf"],
    ["Photo.JPEG", "image/jpeg"],
    ["photo.jpg", "image/jpeg"],
    ["server.log", "text/plain"],
    ["export.csv", "text/csv"],
    ["report.json", "application/json"],
    [
      "deck.pptx",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
  ])("accepts %s as %s", (filename, contentType) => {
    expect(attachmentFileErrors({ filename, contentType, size: 1 })).toEqual(
      [],
    );
  });

  it.each([
    "image/svg+xml",
    "text/html",
    "application/zip",
    "application/x-msdownload",
    "application/vnd.ms-excel.sheet.macroEnabled.12",
    "video/mp4",
  ])("refuses %s, a type outside the closed list", (contentType) => {
    expect(
      fields(attachmentFileErrors({ filename: "a.bin", contentType, size: 1 })),
    ).toEqual(["content_type:unsupported_type"]);
  });

  it("refuses an extension the type does not accept", () => {
    expect(
      fields(
        attachmentFileErrors({
          filename: "invoice.exe",
          contentType: "application/pdf",
          size: 10,
        }),
      ),
    ).toEqual(["filename:extension_mismatch"]);
    expect(
      fields(
        attachmentFileErrors({
          filename: "pdf",
          contentType: "application/pdf",
          size: 10,
        }),
      ),
    ).toEqual(["filename:extension_mismatch"]);
  });

  it("refuses a name above 255 characters and a name with a path", () => {
    expect(
      fields(
        attachmentFileErrors({
          filename: `${"a".repeat(252)}.pdf`,
          contentType: "application/pdf",
          size: 1,
        }),
      ),
    ).toEqual(["filename:too_long"]);
    expect(
      fields(
        attachmentFileErrors({
          filename: "../etc/brief.pdf",
          contentType: "application/pdf",
          size: 1,
        }),
      ),
    ).toEqual(["filename:invalid_filename"]);
  });

  it("refuses a size of zero and one above 25,000,000 bytes, and accepts the cap itself", () => {
    const file = { filename: "a.pdf", contentType: "application/pdf" };
    expect(fields(attachmentFileErrors({ ...file, size: 0 }))).toEqual([
      "size:too_small",
    ]);
    expect(fields(attachmentFileErrors({ ...file, size: 25_000_001 }))).toEqual(
      ["size:too_large"],
    );
    expect(attachmentFileErrors({ ...file, size: 25_000_000 })).toEqual([]);
  });

  it("applies the Widget's cap when given", () => {
    expect(
      fields(
        attachmentFileErrors(
          {
            filename: "a.pdf",
            contentType: "application/pdf",
            size: 4_000_001,
          },
          WIDGET_ATTACHMENT_MAX_SIZE,
        ),
      ),
    ).toEqual(["size:too_large"]);
  });

  it("lists eleven types", () => {
    expect(ATTACHMENT_CONTENT_TYPES).toHaveLength(11);
  });
});

// The Widget cannot import from the web app, so `@fasterfixes/core` holds a
// copy of the closed list. A Widget offering a file the server refuses, or
// refusing one it takes, fails here.
describe("the Widget's copy of the closed list", () => {
  it("names the same types with the same extensions as the server", () => {
    expect(WIDGET_EXTENSIONS_BY_TYPE).toEqual(ATTACHMENT_EXTENSIONS_BY_TYPE);
  });

  it("has the server's caps", () => {
    expect(WIDGET_MAX_SIZE).toBe(WIDGET_ATTACHMENT_MAX_SIZE);
    expect(WIDGET_ATTACHMENTS_PER_PARENT).toBe(ATTACHMENTS_PER_PARENT);
  });

  // The reply field of the Widget stops where the server refuses a Reply.
  it("has the server's length of a Reply", () => {
    expect(REPLY_BODY_MAX_LENGTH).toBe(COMMENT_BODY_MAX_LENGTH);
  });
});
