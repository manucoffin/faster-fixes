import { REPLY_BODY_MAX_LENGTH } from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

import { canSendReply, createDraftStore } from "./reply-draft.js";

const draft = { text: "", sending: false, failed: false };

describe("canSendReply", () => {
  it("waits for a text", () => {
    expect(canSendReply(draft)).toBe(false);
  });

  it("waits for more than blank lines", () => {
    expect(canSendReply({ ...draft, text: "  \n\n " })).toBe(false);
  });

  it("sends a text", () => {
    expect(canSendReply({ ...draft, text: "Still broken." })).toBe(true);
  });

  it("sends again after a failed send", () => {
    expect(
      canSendReply({ ...draft, text: "Still broken.", failed: true }),
    ).toBe(true);
  });

  it("waits while the Reply is sending", () => {
    expect(
      canSendReply({ ...draft, text: "Still broken.", sending: true }),
    ).toBe(false);
  });

  it("sends files alone", () => {
    expect(canSendReply(draft, { count: 2, busy: false })).toBe(true);
  });

  it("sends files under blank lines", () => {
    expect(
      canSendReply({ ...draft, text: " \n" }, { count: 1, busy: false }),
    ).toBe(true);
  });

  it("waits for a file still uploading or resizing", () => {
    expect(canSendReply(draft, { count: 1, busy: true })).toBe(false);
    expect(
      canSendReply(
        { ...draft, text: "See the file." },
        { count: 1, busy: true },
      ),
    ).toBe(false);
  });

  it("waits while a Reply of files is sending", () => {
    expect(
      canSendReply({ ...draft, sending: true }, { count: 1, busy: false }),
    ).toBe(false);
  });

  it("refuses a text above the length limit even with files", () => {
    const text = "a".repeat(REPLY_BODY_MAX_LENGTH + 1);
    expect(canSendReply({ ...draft, text }, { count: 1, busy: false })).toBe(
      false,
    );
  });

  it("takes a text at the length limit and refuses one above it", () => {
    const text = "a".repeat(REPLY_BODY_MAX_LENGTH);
    expect(canSendReply({ ...draft, text })).toBe(true);
    expect(canSendReply({ ...draft, text: `${text}a` })).toBe(false);
  });
});

describe("createDraftStore", () => {
  it("starts every Feedback empty", () => {
    expect(createDraftStore().get("fb_1")).toEqual(draft);
  });

  it("keeps the text of each Feedback apart", () => {
    const drafts = createDraftStore();
    drafts.update("fb_1", { text: "First" });
    drafts.update("fb_2", { text: "Second" });
    expect(drafts.get("fb_1").text).toBe("First");
    expect(drafts.get("fb_2").text).toBe("Second");
  });

  it("keeps the text after a failed send", () => {
    const drafts = createDraftStore();
    drafts.update("fb_1", { text: "Still broken.", sending: true });
    drafts.update("fb_1", { sending: false, failed: true });
    expect(drafts.get("fb_1")).toEqual({
      text: "Still broken.",
      sending: false,
      failed: true,
    });
  });

  it("empties the Feedback's draft once its Reply is sent", () => {
    const drafts = createDraftStore();
    drafts.update("fb_1", { text: "Still broken.", sending: true });
    drafts.update("fb_1", { text: "", sending: false, failed: false });
    expect(drafts.get("fb_1")).toEqual(draft);
  });
});
