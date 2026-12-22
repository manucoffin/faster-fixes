import { describe, expect, it } from "vitest";

import {
  canSubmitComment,
  getComposerAttachmentIds,
} from "./comment-composer-state";

const ready = (id: string) => ({ state: "ready" as const, attachmentId: id });
const uploading = { state: "uploading" as const, attachmentId: null };

describe("canSubmitComment", () => {
  it("needs a text or an Attachment", () => {
    expect(canSubmitComment({ body: "  ", attachments: [] })).toBe(false);
    expect(canSubmitComment({ body: "Fixed.", attachments: [] })).toBe(true);
  });

  it("posts a Comment made of Attachments alone", () => {
    expect(canSubmitComment({ body: "", attachments: [ready("a1")] })).toBe(
      true,
    );
  });

  it("waits while a file uploads, even with a text", () => {
    expect(
      canSubmitComment({
        body: "See the log.",
        attachments: [ready("a1"), uploading],
      }),
    ).toBe(false);
    expect(canSubmitComment({ body: "", attachments: [uploading] })).toBe(
      false,
    );
  });
});

describe("getComposerAttachmentIds", () => {
  it("names the uploaded chips still shown, in their order", () => {
    expect(
      getComposerAttachmentIds([ready("a2"), ready("a1"), uploading]),
    ).toEqual(["a2", "a1"]);
  });
});
