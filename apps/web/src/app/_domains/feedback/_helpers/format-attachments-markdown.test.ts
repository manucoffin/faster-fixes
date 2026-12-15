import { describe, expect, it } from "vitest";

import { formatAttachmentsMarkdown } from "./format-attachments-markdown";

describe("formatAttachmentsMarkdown", () => {
  it("lists each Attachment with its name linked to its signed read, its type and its size", () => {
    expect(
      formatAttachmentsMarkdown([
        {
          filename: "brief.pdf",
          contentType: "application/pdf",
          size: 182_044,
          url: "https://storage.test/brief.pdf?signature=1",
        },
        {
          filename: "notes.txt",
          contentType: "text/plain",
          size: 640,
          url: null,
        },
      ]),
    ).toBe(
      [
        "## Attachments",
        "",
        "- [brief.pdf](https://storage.test/brief.pdf?signature=1) · application/pdf · 182 KB",
        "- notes.txt · text/plain · 640 B",
      ].join("\n"),
    );
  });

  it("is empty for a Feedback with no Attachment", () => {
    expect(formatAttachmentsMarkdown([])).toBe("");
  });
});
