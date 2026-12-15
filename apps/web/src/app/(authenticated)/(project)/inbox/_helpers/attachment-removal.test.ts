import { describe, expect, it } from "vitest";

import { getAttachmentRemoval } from "./attachment-removal";

describe("getAttachmentRemoval", () => {
  it("removes an Attachment of the Feedback alone", () => {
    expect(getAttachmentRemoval({ kind: "feedback" })).toBe("remove");
  });

  it("removes a file of a Comment that keeps its text", () => {
    expect(
      getAttachmentRemoval({
        kind: "comment",
        body: "See the log.",
        attachmentCount: 1,
      }),
    ).toBe("remove");
  });

  it("removes one of several files of a Comment with no text", () => {
    expect(
      getAttachmentRemoval({ kind: "comment", body: "", attachmentCount: 2 }),
    ).toBe("remove");
  });

  it("sends the last file of a Comment with no text to the Comment's deletion", () => {
    expect(
      getAttachmentRemoval({ kind: "comment", body: "  ", attachmentCount: 1 }),
    ).toBe("delete_comment");
  });
});
