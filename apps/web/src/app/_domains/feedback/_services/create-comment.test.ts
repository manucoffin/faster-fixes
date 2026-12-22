import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AttachmentNotAttachableError } from "../_helpers/attachment-refusal";

const inngestSend = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

const { createComment } = await import("./create-comment");

beforeEach(() => {
  inngestSend.mockClear();
});

type FakeDb = NonNullable<Parameters<typeof createComment>[1]>;

function fakeDb({
  feedback = {
    reviewerId: "reviewer_1",
    project: { organizationId: "org_1" },
  } as { reviewerId: string; project: { organizationId: string } } | null,
  membership = { user: { name: "Alex Martin", email: "alex@example.com" } } as {
    user: { name: string; email: string };
  } | null,
  attachments = [] as AttachmentRow[],
} = {}) {
  const attachmentTable = attachments.map((row) => ({ ...row }));
  const db = {
    attachmentTable,
    attachment: {
      findMany: vi.fn(({ where }: { where: Where }) =>
        Promise.resolve(attachmentTable.filter((row) => matches(row, where))),
      ),
      updateMany: vi.fn(
        ({ where, data }: { where: Where; data: Record<string, unknown> }) => {
          const rows = attachmentTable.filter((row) => matches(row, where));
          for (const row of rows) Object.assign(row, data);
          return Promise.resolve({ count: rows.length });
        },
      ),
    },
    feedback: {
      findUnique: vi.fn().mockResolvedValue(feedback),
      findFirst: vi.fn().mockResolvedValue(
        feedback && {
          reviewerId: feedback.reviewerId,
          project: feedback.project,
        },
      ),
      update: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    agentToken: {
      findUnique: vi.fn().mockResolvedValue({ name: "Release bot" }),
    },
    comment: {
      create: vi
        .fn()
        .mockResolvedValue({ id: "comment_1", createdAt: CREATED_AT }),
    },
    $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return db as unknown as FakeDb & {
    attachmentTable: AttachmentRow[];
    attachment: { updateMany: ReturnType<typeof vi.fn> };
    feedback: {
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    comment: { create: ReturnType<typeof vi.fn> };
  };
}

const CREATED_AT = new Date("2026-12-15T10:00:00Z");

type AttachmentRow = Record<string, unknown> & { id: string };
type Where = Record<string, unknown>;

// Postgres on the attachment table: equality, `null` and `{ in }` conditions.
function matches(row: AttachmentRow, where: Where) {
  return Object.entries(where).every(([field, condition]) =>
    condition !== null && typeof condition === "object" && "in" in condition
      ? (condition.in as unknown[]).includes(row[field])
      : (row[field] ?? null) === condition,
  );
}

/** A ready, unattached Attachment the Member `user_1` uploaded in `org_1`. */
function uploaded(id: string, overrides: Partial<AttachmentRow> = {}) {
  return {
    id,
    organizationId: "org_1",
    state: "ready",
    feedbackId: null,
    commentId: null,
    uploaderKind: "user",
    uploaderUserId: "user_1",
    uploaderReviewerId: null,
    uploaderTokenId: null,
    ...overrides,
  };
}

const input = {
  feedbackId: "feedback_1",
  body: "The button overlaps on **Safari** only.",
  visibility: "internal" as const,
  actor: { kind: "user" as const, userId: "user_1" },
};

describe("createComment", () => {
  it("stores an Internal note written by a Member under their name", async () => {
    const db = fakeDb();

    await expect(createComment(input, db)).resolves.toEqual({
      id: "comment_1",
    });
    expect(db.comment.create).toHaveBeenCalledWith({
      data: {
        feedbackId: "feedback_1",
        visibility: "internal",
        body: "The button overlaps on **Safari** only.",
        authorKind: "user",
        authorUserId: "user_1",
        authorName: "Alex Martin",
        authorClientName: null,
        authorTokenId: null,
        notificationPending: false,
      },
      select: { id: true, createdAt: true },
    });
  });

  it("keeps the MCP client a Member wrote through", async () => {
    const db = fakeDb();

    await createComment(
      { ...input, actor: { ...input.actor, clientName: "Claude Code" } },
      db,
    );

    expect(db.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          authorName: "Alex Martin",
          authorClientName: "Claude Code",
        }),
      }),
    );
  });

  it("stores a Reply written by a Member and leaves the Status alone", async () => {
    const db = fakeDb();

    await createComment({ ...input, visibility: "reviewer" }, db);

    expect(db.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          visibility: "reviewer",
          authorKind: "user",
        }) as unknown,
      }),
    );
    expect(db.feedback.update).not.toHaveBeenCalled();
  });

  it("ends Awaiting reply with a Reply, answered when it was written", async () => {
    const db = fakeDb();

    await createComment({ ...input, visibility: "reviewer" }, db);

    expect(db.feedback.updateMany).toHaveBeenCalledWith({
      where: { id: "feedback_1" },
      data: { awaitingReplySince: null, replyAnsweredAt: CREATED_AT },
    });
  });

  it("marks a Reply as having a Reviewer notification pending and opens its window", async () => {
    const db = fakeDb();

    await createComment({ ...input, visibility: "reviewer" }, db);

    expect(db.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ notificationPending: true }) as unknown,
      }),
    );
    expect(inngestSend).toHaveBeenCalledWith({
      name: "reviewer/notification.requested",
      data: { reviewerId: "reviewer_1", feedbackId: "feedback_1" },
    });
  });

  it("starts no Reviewer notification with an Internal note", async () => {
    const db = fakeDb();

    await createComment(input, db);

    expect(db.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          notificationPending: false,
        }) as unknown,
      }),
    );
    expect(inngestSend).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: "reviewer/notification.requested" }),
    );
  });

  describe("announcing the Comment", () => {
    it.each([
      ["an Internal note", { visibility: "internal" as const }],
      ["a Reply", { visibility: "reviewer" as const }],
      [
        "a Reply sent with notify: false",
        { visibility: "reviewer" as const, notify: false },
      ],
    ])("announces %s once stored", async (_case, options) => {
      await createComment({ ...input, ...options }, fakeDb());

      const announced = inngestSend.mock.calls.filter(
        (call) => (call[0] as { name: string }).name === "comment/created",
      );
      expect(announced).toEqual([
        [
          {
            name: "comment/created",
            data: {
              feedbackId: "feedback_1",
              commentId: "comment_1",
              authorKind: "user",
            },
          },
        ],
      ]);
    });

    it("requests no Reviewer notification for a Reply sent with notify: false", async () => {
      await createComment(
        { ...input, visibility: "reviewer", notify: false },
        fakeDb(),
      );

      expect(inngestSend).not.toHaveBeenCalledWith(
        expect.objectContaining({ name: "reviewer/notification.requested" }),
      );
    });

    it("announces a token's Comment with the token as author kind", async () => {
      const announceComment = vi.fn().mockResolvedValue(undefined);

      await createComment(
        {
          ...input,
          actor: { kind: "api", apiTokenId: "token_1" },
          projectIds: ["project_1"],
        },
        fakeDb(),
        undefined,
        announceComment,
      );

      expect(announceComment).toHaveBeenCalledWith({
        feedbackId: "feedback_1",
        commentId: "comment_1",
        authorKind: "api",
      });
    });

    it("keeps the Comment posted, and its notification requested, when the announcement fails", async () => {
      const requestNotification = vi.fn().mockResolvedValue(undefined);
      const announceComment = vi.fn().mockRejectedValue(new Error("down"));

      await expect(
        createComment(
          { ...input, visibility: "reviewer" },
          fakeDb(),
          requestNotification,
          announceComment,
        ),
      ).resolves.toEqual({ id: "comment_1" });
      expect(requestNotification).toHaveBeenCalled();
    });

    it("announces nothing when the Comment is refused", async () => {
      await expect(
        createComment(input, fakeDb({ membership: null })),
      ).rejects.toThrow(ForbiddenError);

      expect(inngestSend).not.toHaveBeenCalled();
    });
  });

  it("keeps the Reply posted when its notification cannot be requested", async () => {
    const db = fakeDb();
    const requestNotification = vi.fn().mockRejectedValue(new Error("down"));

    await expect(
      createComment(
        { ...input, visibility: "reviewer" },
        db,
        requestNotification,
      ),
    ).resolves.toEqual({ id: "comment_1" });
  });

  it("never touches Awaiting reply with an Internal note", async () => {
    const db = fakeDb();

    await createComment(input, db);

    expect(db.feedback.updateMany).not.toHaveBeenCalled();
  });

  it("keeps the body as written, `@name` included", async () => {
    const db = fakeDb();
    const body = "  @sam can you check this?\n";

    await createComment({ ...input, body }, db);

    expect(db.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ body }) as unknown,
      }),
    );
  });

  it("falls back to the email when the Member has no name", async () => {
    const db = fakeDb({ membership: { user: { name: "", email: "a@b.co" } } });

    await createComment(input, db);

    expect(db.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ authorName: "a@b.co" }) as unknown,
      }),
    );
  });

  it("never changes the Feedback's Status", async () => {
    const db = fakeDb();

    await createComment(input, db);

    expect(db.feedback.update).not.toHaveBeenCalled();
  });

  it.each([
    ["an empty body", ""],
    ["a whitespace-only body", " \n\t "],
  ])("refuses %s", async (_case, body) => {
    const db = fakeDb();

    await expect(createComment({ ...input, body }, db)).rejects.toThrow(
      new BadRequestError("Write a comment first."),
    );
    expect(db.comment.create).not.toHaveBeenCalled();
  });

  it("accepts a body of exactly 10,000 characters", async () => {
    const db = fakeDb();

    await createComment({ ...input, body: "a".repeat(10_000) }, db);

    expect(db.comment.create).toHaveBeenCalled();
  });

  it("refuses a body over 10,000 characters", async () => {
    const db = fakeDb();

    await expect(
      createComment({ ...input, body: "a".repeat(10_001) }, db),
    ).rejects.toThrow(
      new BadRequestError("A comment is 10,000 characters at most."),
    );
    expect(db.comment.create).not.toHaveBeenCalled();
  });

  it("reports an unknown Feedback as not found", async () => {
    await expect(
      createComment(input, fakeDb({ feedback: null })),
    ).rejects.toThrow(new NotFoundError("Feedback not found."));
  });

  it("refuses a User who is not a Member of the Feedback's Organization", async () => {
    const db = fakeDb({ membership: null });

    await expect(createComment(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(db.member.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: "org_1", userId: "user_1" },
      }),
    );
    expect(db.comment.create).not.toHaveBeenCalled();
  });

  describe("through an API token", () => {
    const asToken = {
      feedbackId: "feedback_1",
      body: "Fixed in `checkout/save.ts`.",
      visibility: "internal" as const,
      actor: { kind: "api" as const, apiTokenId: "token_1" },
      projectIds: ["project_1"],
    };

    it("stores the Comment with the token as author, never a Member", async () => {
      const db = fakeDb();

      await createComment(asToken, db);

      expect(db.comment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            authorKind: "api",
            authorUserId: null,
            authorTokenId: "token_1",
            authorName: "Release bot",
          }) as unknown,
        }),
      );
      expect(db.member.findFirst).not.toHaveBeenCalled();
    });

    it("ends Awaiting reply with a Reply and opens its notification window", async () => {
      const db = fakeDb();

      await createComment({ ...asToken, visibility: "reviewer" }, db);

      expect(db.feedback.updateMany).toHaveBeenCalled();
      expect(inngestSend).toHaveBeenCalledWith({
        name: "reviewer/notification.requested",
        data: { reviewerId: "reviewer_1", feedbackId: "feedback_1" },
      });
    });

    it("reports a Feedback outside the covered Projects as not found", async () => {
      const db = fakeDb({ feedback: null });

      await expect(createComment(asToken, db)).rejects.toThrow(
        new NotFoundError("Feedback not found."),
      );
      expect(db.feedback.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "feedback_1", projectId: { in: ["project_1"] } },
        }),
      );
      expect(db.comment.create).not.toHaveBeenCalled();
    });
  });

  describe("Attachments", () => {
    it("attaches the Attachments named to the new Comment", async () => {
      const db = fakeDb({
        attachments: [uploaded("attachment_1"), uploaded("attachment_2")],
      });

      await createComment(
        { ...input, attachmentIds: ["attachment_1", "attachment_2"] },
        db,
      );

      expect(db.attachmentTable.map((row) => row.commentId)).toEqual([
        "comment_1",
        "comment_1",
      ]);
    });

    it("accepts an empty body when the Comment carries an Attachment", async () => {
      const db = fakeDb({ attachments: [uploaded("attachment_1")] });

      await expect(
        createComment(
          { ...input, body: "", attachmentIds: ["attachment_1"] },
          db,
        ),
      ).resolves.toEqual({ id: "comment_1" });
    });

    it("still refuses a Comment with neither a body nor an Attachment", async () => {
      const db = fakeDb();

      await expect(
        createComment({ ...input, body: " ", attachmentIds: [] }, db),
      ).rejects.toBeInstanceOf(BadRequestError);
      expect(db.comment.create).not.toHaveBeenCalled();
    });

    it("refuses more than five Attachments", async () => {
      const ids = ["a1", "a2", "a3", "a4", "a5", "a6"];
      const db = fakeDb({ attachments: ids.map((id) => uploaded(id)) });

      await expect(
        createComment({ ...input, attachmentIds: ids }, db),
      ).rejects.toThrow("You can attach up to 5 files.");
      expect(db.comment.create).not.toHaveBeenCalled();
    });

    it.each([
      ["an unknown id", {}, "attachment_missing", "attachment_not_found"],
      [
        "an id another Member uploaded",
        { uploaderUserId: "user_2" },
        "attachment_9",
        "attachment_not_found",
      ],
      [
        "an id an API token uploaded",
        { uploaderKind: "api", uploaderUserId: null, uploaderTokenId: "t_1" },
        "attachment_9",
        "attachment_not_found",
      ],
      [
        "an id of another Organization",
        { organizationId: "org_2" },
        "attachment_9",
        "attachment_not_found",
      ],
      [
        "an id still uploading",
        { state: "uploading" },
        "attachment_9",
        "attachment_not_ready",
      ],
      [
        "an id attached to a Comment",
        { commentId: "comment_0" },
        "attachment_9",
        "attachment_already_attached",
      ],
      [
        "an id attached to a Feedback",
        { feedbackId: "feedback_0" },
        "attachment_9",
        "attachment_already_attached",
      ],
      ["an id named twice", {}, "attachment_1", "attachment_already_attached"],
    ])(
      "refuses %s at its index, and creates nothing",
      async (_case, overrides, id, reason) => {
        const db = fakeDb({
          attachments: [
            uploaded("attachment_1"),
            uploaded("attachment_9", overrides),
          ],
        });

        const refusal = createComment(
          { ...input, attachmentIds: ["attachment_1", id] },
          db,
        );

        await expect(refusal).rejects.toBeInstanceOf(
          AttachmentNotAttachableError,
        );
        await expect(refusal).rejects.toMatchObject({ reason, index: 1 });
        expect(db.comment.create).not.toHaveBeenCalled();
        expect(
          db.attachmentTable.every((row) => row.commentId !== "comment_1"),
        ).toBe(true);
      },
    );

    it("lets an API token attach only what it uploaded", async () => {
      const db = fakeDb({
        attachments: [
          uploaded("attachment_1", {
            uploaderKind: "api",
            uploaderUserId: null,
            uploaderTokenId: "token_1",
          }),
        ],
      });

      await createComment(
        {
          ...input,
          actor: { kind: "api", apiTokenId: "token_1" },
          projectIds: ["project_1"],
          attachmentIds: ["attachment_1"],
        },
        db,
      );

      expect(db.attachmentTable[0]?.commentId).toBe("comment_1");
    });

    it("refuses an Attachment taken by another Comment between the check and the write", async () => {
      const db = fakeDb({ attachments: [uploaded("attachment_1")] });
      db.attachment.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(
        createComment({ ...input, attachmentIds: ["attachment_1"] }, db),
      ).rejects.toMatchObject({ reason: "attachment_already_attached" });
    });
  });
});
