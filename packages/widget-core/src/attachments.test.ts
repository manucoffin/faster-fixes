import { describe, expect, it } from "vitest";

import {
  ATTACHMENT_PICKER_ACCEPT,
  getAttachmentContentType,
} from "./attachments.js";

describe("getAttachmentContentType", () => {
  it.each([
    ["brief.pdf", "application/pdf"],
    ["Photo.JPEG", "image/jpeg"],
    ["photo.jpg", "image/jpeg"],
    ["server.log", "text/plain"],
    ["export.csv", "text/csv"],
    ["archive.tar.json", "application/json"],
    [
      "deck.pptx",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
  ])("reads %s as %s", (filename, contentType) => {
    expect(getAttachmentContentType(filename)).toBe(contentType);
  });

  it.each([
    "logo.svg",
    "page.html",
    "files.zip",
    "setup.exe",
    "macro.xlsm",
    "clip.mp4",
    "README",
    "pdf",
  ])("refuses %s, outside the closed list", (filename) => {
    expect(getAttachmentContentType(filename)).toBeNull();
  });
});

describe("ATTACHMENT_PICKER_ACCEPT", () => {
  it("restricts the picker to every accepted extension", () => {
    expect(ATTACHMENT_PICKER_ACCEPT.split(",")).toEqual([
      ".png",
      ".jpg",
      ".jpeg",
      ".webp",
      ".gif",
      ".pdf",
      ".txt",
      ".log",
      ".csv",
      ".json",
      ".docx",
      ".xlsx",
      ".pptx",
    ]);
  });
});
