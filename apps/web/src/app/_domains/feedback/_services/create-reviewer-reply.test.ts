import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

const inngestSend = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

const { createReviewerReply } = await import("./create-reviewer-reply");

type FakeDb = NonNullable<Parameters<typeof createReviewerReply>[1]>;

function fakeDb({
  feedback = {
    reviewer: { id: "reviewer_1", name: "Jane Client" },
    project: { organizationId: "org_1" },
  } as {
    reviewer: { id: string; name: string };
    project: { organizationId: string };
  } | null,
  uploads = [] as Record<string, unknown>[],
} = {}) {
  const db = {
    feedback: {
      findUnique: vi.fn().mockResolvedValue(feedback),
      update: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    comment: {
      create: vi
        .fn()
        .mockResolvedValue({ id: "comment_1", createdAt: CREATED_AT }),
    },
    attachment: {
      findMany: vi.fn().mockResolvedValue(uploads),
      updateMany: vi.fn().mockResolvedValue({ count: uploads.length }),
    },
    $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return db as unknown as FakeDb & {
    feedback: {
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    comment: { create: ReturnType<typeof vi.fn> };
    attachment: { updateMany: ReturnType<typeof vi.fn> };
  };
}

const CREATED_AT = new Date("2026-12-15T10:00:00Z");

const input = {
  feedbackId: "feedback_1",
  body: "Still broken on **Chrome**.",
  actor: { kind: "reviewer" as const, reviewerId: "reviewer_1" },
};

beforeEach(() => {
  inngestSend.mockClear();
});

describe("createReviewerReply", () => {
  it("stores a Reply by the Feedback's Reviewer under their name", async () => {
    const db = fakeDb();

    await expect(createReviewerReply(input, db)).resolves.toEqual({
      id: "comment_1",
      createdAt: CREATED_AT,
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
      select: { id: true, createdAt: true },
    });
  });

  it("starts Awaiting reply since the Reply when the Feedback is not already", async () => {
    const db = fakeDb();

    await createReviewerReply(input, db);

    expect(db.feedback.updateMany).toHaveBeenCalledWith({
      where: { id: "feedback_1", awaitingReplySince: null },
      data: { awaitingReplySince: CREATED_AT },
    });
  });

  it("starts nothing when the Reviewer is refused", async () => {
    const db = fakeDb();

    await expect(
      createReviewerReply(
        { ...input, actor: { kind: "reviewer", reviewerId: "reviewer_2" } },
        db,
      ),
    ).rejects.toThrow(ForbiddenError);
    expect(db.feedback.updateMany).not.toHaveBeenCalled();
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

  it("opens the window of the email to Members with the new Comment", async () => {
    await createReviewerReply(input, fakeDb());

    expect(inngestSend).toHaveBeenCalledWith({
      name: "comment/created",
      data: {
        feedbackId: "feedback_1",
        commentId: "comment_1",
        authorKind: "reviewer",
      },
    });
  });

  it("keeps the Reply posted when the event cannot be sent", async () => {
    const announceReply = vi.fn().mockRejectedValue(new Error("down"));

    await expect(
      createReviewerReply(input, fakeDb(), announceReply),
    ).resolves.toEqual({ id: "comment_1", createdAt: CREATED_AT });
  });

  it("announces nothing when the Reviewer is refused", async () => {
    await expect(
      createReviewerReply(
        { ...input, actor: { kind: "reviewer", reviewerId: "reviewer_2" } },
        fakeDb(),
      ),
    ).rejects.toThrow(ForbiddenError);
    expect(inngestSend).not.toHaveBeenCalled();
  });

  it("attaches the Reviewer's uploads to the Reply, which may then have no text", async () => {
    const db = fakeDb({
      uploads: [
        {
          id: "attachment_1",
          state: "ready",
          feedbackId: null,
          commentId: null,
        },
      ],
    });

    await createReviewerReply(
      { ...input, body: "", attachmentIds: ["attachment_1"] },
      db,
    );

    expect(db.attachment.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: { in: ["attachment_1"] },
        organizationId: "org_1",
        uploaderKind: "reviewer",
        uploaderReviewerId: "reviewer_1",
      }) as unknown,
      data: { commentId: "comment_1" },
    });
  });

  it("refuses an id the Reviewer did not upload and stores nothing", async () => {
    const db = fakeDb();

    await expect(
      createReviewerReply({ ...input, attachmentIds: ["attachment_9"] }, db),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(db.comment.create).not.toHaveBeenCalled();
  });
});
