import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import { createReviewerReply } from "./create-reviewer-reply";

type FakeDb = NonNullable<Parameters<typeof createReviewerReply>[1]>;

function fakeDb({
  feedback = { reviewer: { id: "reviewer_1", name: "Jane Client" } } as {
    reviewer: { id: string; name: string };
  } | null,
} = {}) {
  return {
    feedback: {
      findUnique: vi.fn().mockResolvedValue(feedback),
      update: vi.fn(),
    },
    comment: { create: vi.fn().mockResolvedValue({ id: "comment_1" }) },
  } as unknown as FakeDb & {
    feedback: { update: ReturnType<typeof vi.fn> };
    comment: { create: ReturnType<typeof vi.fn> };
  };
}

const input = {
  feedbackId: "feedback_1",
  body: "Still broken on **Chrome**.",
  actor: { kind: "reviewer" as const, reviewerId: "reviewer_1" },
};

describe("createReviewerReply", () => {
  it("stores a Reply by the Feedback's Reviewer under their name", async () => {
    const db = fakeDb();

    await expect(createReviewerReply(input, db)).resolves.toEqual({
      id: "comment_1",
    });
    expect(db.comment.create).toHaveBeenCalledWith({
      data: {
        feedbackId: "feedback_1",
        visibility: "reviewer",
        body: "Still broken on **Chrome**.",
        authorKind: "reviewer",
        authorReviewerId: "reviewer_1",
        authorName: "Jane Client",
      },
      select: { id: true },
    });
  });

  it("never changes the Feedback's Status", async () => {
    const db = fakeDb();

    await createReviewerReply(input, db);

    expect(db.feedback.update).not.toHaveBeenCalled();
  });

  it("refuses a Reviewer who is not the Feedback's own", async () => {
    const db = fakeDb();

    await expect(
      createReviewerReply(
        { ...input, actor: { kind: "reviewer", reviewerId: "reviewer_2" } },
        db,
      ),
    ).rejects.toThrow(ForbiddenError);
    expect(db.comment.create).not.toHaveBeenCalled();
  });

  it.each([
    ["an empty body", "", "Write a comment first."],
    ["a whitespace-only body", " \n ", "Write a comment first."],
    [
      "a body over 10,000 characters",
      "a".repeat(10_001),
      "A comment is 10,000 characters at most.",
    ],
  ])("refuses %s", async (_case, body, message) => {
    const db = fakeDb();

    await expect(createReviewerReply({ ...input, body }, db)).rejects.toThrow(
      new BadRequestError(message),
    );
    expect(db.comment.create).not.toHaveBeenCalled();
  });

  it("accepts a body of exactly 10,000 characters", async () => {
    const db = fakeDb();

    await createReviewerReply({ ...input, body: "a".repeat(10_000) }, db);

    expect(db.comment.create).toHaveBeenCalled();
  });

  it("reports an unknown Feedback as not found", async () => {
    await expect(
      createReviewerReply(input, fakeDb({ feedback: null })),
    ).rejects.toThrow(new NotFoundError("Feedback not found."));
  });
});
