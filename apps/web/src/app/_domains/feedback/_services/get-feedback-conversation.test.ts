import { fingerprintReviewerEmail } from "@/app/_domains/project";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getFeedbackConversation } from "./get-feedback-conversation";

vi.mock("@/server/storage/objects", () => ({
  getStorageObjectUrl: (
    { key }: { key: string },
    expiresIn: number,
    options?: { download?: { filename: string } },
  ) =>
    Promise.resolve(
      `https://storage.test/${key}?expires=${expiresIn}&download=${options?.download?.filename ?? ""}`,
    ),
}));

type FakeDb = NonNullable<Parameters<typeof getFeedbackConversation>[1]>;

const FEEDBACK_CREATED_AT = new Date("2026-12-14T09:00:00Z");

const storedFeedback = {
  createdAt: FEEDBACK_CREATED_AT,
  origin: "widget",
  awaitingReplySince: null as Date | null,
  reviewer: {
    name: "Jane Client",
    isActive: true,
    email: "jane@example.com" as string | null,
    stoppedEmailFingerprints: [] as string[],
    videoShareTokenHash: null as string | null,
  },
  video: null as { shareTokenHash: string } | null,
  project: { organizationId: "org_1", notifyReviewerOnReply: true },
  attachments: [] as unknown[],
};

const storedNote = {
  id: "comment_1",
  visibility: "internal",
  body: "Reproduced on Safari.",
  editedAt: null,
  createdAt: new Date("2026-12-14T10:00:00Z"),
  authorKind: "user",
  authorUserId: "user_1",
  authorName: "Alex Martin",
  authorClientName: null as string | null,
  authorUser: {
    name: "Alex Martin",
    image: "avatars/alex.png",
    members: [{ id: "member_1" }],
  },
  notifiedAt: null as Date | null,
  notificationPending: false,
  attachments: [] as unknown[],
};

const storedStatusChange = {
  id: "entry_1",
  type: "feedback.status_changed",
  data: { previousStatus: "new", newStatus: "in_progress" },
  createdAt: new Date("2026-12-14T11:00:00Z"),
  actorKind: "api",
  feedbackId: "feedback_1",
  actorName: "CI bot",
  actorUserId: null as string | null,
  actorReviewerId: null as string | null,
  actorTokenId: "token_1" as string | null,
  actorTracker: null as string | null,
  actorClientName: null as string | null,
};

type StoredUser = { id: string; name: string; members: { id: string }[] };
type StoredRecord = { id: string; name: string };

/** A `findMany` over `records` that honours `where: { id: { in } }`. */
function findManyById<T extends { id: string }>(records: T[]) {
  return vi.fn(({ where }: { where: { id: { in: string[] } } }) =>
    Promise.resolve(records.filter(({ id }) => where.id.in.includes(id))),
  );
}

function fakeDb({
  feedback = storedFeedback as typeof storedFeedback | null,
  membership = { role: "member" } as { role: string } | null,
  comments = [storedNote] as unknown[],
  activityEntries = [storedStatusChange] as unknown[],
  users = [] as StoredUser[],
  reviewers = [{ id: "reviewer_1", name: "Jane Client" }] as StoredRecord[],
  tokens = [{ id: "token_1", name: "CI bot" }] as StoredRecord[],
} = {}) {
  return {
    feedback: { findUnique: vi.fn().mockResolvedValue(feedback) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    comment: { findMany: vi.fn().mockResolvedValue(comments) },
    activityEntry: { findMany: vi.fn().mockResolvedValue(activityEntries) },
    user: { findMany: findManyById(users) },
    reviewer: { findMany: findManyById(reviewers) },
    agentToken: { findMany: findManyById(tokens) },
  } as unknown as FakeDb & {
    comment: { findMany: ReturnType<typeof vi.fn> };
    activityEntry: { findMany: ReturnType<typeof vi.fn> };
    user: { findMany: ReturnType<typeof vi.fn> };
    agentToken: { findMany: ReturnType<typeof vi.fn> };
  };
}

const input = { feedbackId: "feedback_1", userId: "user_1" };
const ceilingAllowed = async () => ({ allowed: true });

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
});

describe("getFeedbackConversation", () => {
  it("returns the Comments and the Activity entries oldest first, with the Feedback's creation", async () => {
    const db = fakeDb();

    await expect(
      getFeedbackConversation(input, db, ceilingAllowed),
    ).resolves.toEqual({
      feedback: {
        createdAt: FEEDBACK_CREATED_AT,
        origin: "widget",
        reviewerName: "Jane Client",
        awaitingReplySince: null,
        replyEmail: "will_email",
        attachments: [],
        permissions: { removeAttachment: false },
      },
      comments: [
        {
          id: "comment_1",
          visibility: "internal",
          body: "Reproduced on Safari.",
          editedAt: null,
          createdAt: new Date("2026-12-14T10:00:00Z"),
          author: {
            kind: "user",
            name: "Alex Martin",
            image: "avatars/alex.png",
            clientName: null,
          },
          attachments: [],
          permissions: { edit: true, delete: true, removeAttachment: true },
          email: null,
          notifiedAt: null,
        },
      ],
      activityEntries: [
        {
          id: "entry_1",
          type: "feedback.status_changed",
          data: { previousStatus: "new", newStatus: "in_progress" },
          createdAt: new Date("2026-12-14T11:00:00Z"),
          actor: { kind: "api", name: "CI bot", clientName: null },
        },
      ],
    });
    const order = [{ createdAt: "asc" }, { id: "asc" }];
    expect(db.comment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { feedbackId: "feedback_1" },
        orderBy: order,
      }),
    );
    expect(db.activityEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { feedbackId: "feedback_1" },
        orderBy: order,
      }),
    );
  });

  it("shows the kept name of a Comment's author once the User is gone", async () => {
    const db = fakeDb({
      comments: [{ ...storedNote, authorUserId: null, authorUser: null }],
    });

    const { comments } = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(comments[0]?.author).toEqual({
      kind: "user",
      name: "Alex Martin",
      image: null,
      clientName: null,
    });
  });

  it("shows the kept name of a Comment's author who left the Organization", async () => {
    const db = fakeDb({
      comments: [
        {
          ...storedNote,
          authorName: "Alex Martin",
          authorUser: { name: "Alex M.", image: null, members: [] },
        },
      ],
    });

    const { comments } = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(comments[0]?.author.name).toBe("Alex Martin");
  });

  it("names an Actor who left the Organization by the kept copy", async () => {
    const db = fakeDb({
      activityEntries: [
        {
          ...storedStatusChange,
          actorKind: "user",
          actorName: "Sam Lee",
          actorTokenId: null,
          actorUserId: "user_3",
        },
      ],
      users: [{ id: "user_3", name: "Samuel Lee", members: [] }],
    });

    const { activityEntries } = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(activityEntries[0]?.actor.name).toBe("Sam Lee");
  });

  it("lets the author edit and delete their Comment, and nobody else edit it", async () => {
    const theirs = { ...storedNote, id: "comment_2", authorUserId: "user_2" };

    const asMember = await getFeedbackConversation(
      input,
      fakeDb({ comments: [storedNote, theirs] }),
    );
    expect(asMember.comments.map(({ permissions }) => permissions)).toEqual([
      { edit: true, delete: true, removeAttachment: true },
      { edit: false, delete: false, removeAttachment: false },
    ]);
    expect(asMember.feedback.permissions.removeAttachment).toBe(false);

    const asAdmin = await getFeedbackConversation(
      input,
      fakeDb({ comments: [theirs], membership: { role: "admin" } }),
    );
    expect(asAdmin.comments[0]?.permissions).toEqual({
      edit: false,
      delete: true,
      removeAttachment: true,
    });
    expect(asAdmin.feedback.permissions.removeAttachment).toBe(true);
  });

  it("returns the deletion of a Comment with its kind and author", async () => {
    const deletion = {
      visibility: "reviewer",
      author: { kind: "reviewer", id: "reviewer_1", name: "Jane Client" },
    };
    const db = fakeDb({
      activityEntries: [
        {
          ...storedStatusChange,
          type: "feedback.comment_deleted",
          data: deletion,
        },
      ],
    });

    const { activityEntries } = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(activityEntries).toEqual([
      expect.objectContaining({
        type: "feedback.comment_deleted",
        data: deletion,
      }),
    ]);
  });

  it("returns a Reviewer's Reply under the Reviewer's current name", async () => {
    const db = fakeDb({
      comments: [
        {
          ...storedNote,
          visibility: "reviewer",
          body: "Still broken.",
          authorKind: "reviewer",
          authorName: "Jane",
          authorUserId: null,
          authorUser: null,
          authorReviewer: { name: "Jane Client" },
        },
      ],
    });

    const { comments } = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(comments[0]).toMatchObject({
      visibility: "reviewer",
      author: { kind: "reviewer", name: "Jane Client", image: null },
    });
  });

  it("names an Actor by its current name, and by the kept copy once its record is gone", async () => {
    const db = fakeDb({
      activityEntries: [
        storedStatusChange,
        { ...storedStatusChange, id: "entry_2", actorTokenId: null },
      ],
      tokens: [{ id: "token_1", name: "Renamed bot" }],
    });

    const { activityEntries } = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(activityEntries.map(({ actor }) => actor.name)).toEqual([
      "Renamed bot",
      "CI bot",
    ]);
  });

  it("returns the creation entry with its origin", async () => {
    const db = fakeDb({
      activityEntries: [
        {
          ...storedStatusChange,
          type: "feedback.created",
          data: { origin: "video" },
          actorKind: "reviewer",
          actorName: "Jane Client",
          actorTokenId: null,
          actorReviewerId: "reviewer_1",
        },
      ],
    });

    const { activityEntries } = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(activityEntries).toEqual([
      expect.objectContaining({
        type: "feedback.created",
        data: { origin: "video" },
        actor: { kind: "reviewer", name: "Jane Client", clientName: null },
      }),
    ]);
  });

  it("says since when a Feedback is Awaiting reply", async () => {
    const since = new Date("2026-12-15T08:00:00Z");
    const db = fakeDb({
      feedback: { ...storedFeedback, awaitingReplySince: since },
    });

    const conversation = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(conversation.feedback.awaitingReplySince).toEqual(since);
  });

  it('returns a "No reply needed" entry with its Actor', async () => {
    const db = fakeDb({
      activityEntries: [
        {
          ...storedStatusChange,
          id: "entry_2",
          type: "feedback.reply_not_needed",
          data: {},
          actorKind: "user",
          actorName: "Sam Lee",
          actorTokenId: null,
        },
      ],
    });

    const conversation = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(conversation.activityEntries).toEqual([
      expect.objectContaining({
        type: "feedback.reply_not_needed",
        data: {},
        actor: { kind: "user", name: "Sam Lee", clientName: null },
      }),
    ]);
  });

  it("names the MCP client a Member acted through, on an Activity entry and a Comment", async () => {
    const db = fakeDb({
      comments: [{ ...storedNote, authorClientName: "Claude Code" }],
      activityEntries: [
        {
          ...storedStatusChange,
          actorKind: "user",
          actorName: "Alex Martin",
          actorUserId: "user_1",
          actorTokenId: null,
          actorClientName: "Claude Code",
        },
      ],
    });

    const { comments, activityEntries } = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(comments[0]?.author.clientName).toBe("Claude Code");
    expect(activityEntries[0]?.actor).toEqual({
      kind: "user",
      name: "Alex Martin",
      clientName: "Claude Code",
    });
  });

  it("leaves out an entry it cannot read", async () => {
    const db = fakeDb({
      activityEntries: [
        { ...storedStatusChange, type: "feedback.unknown" },
        { ...storedStatusChange, id: "entry_2", data: {} },
      ],
    });

    await expect(
      getFeedbackConversation(input, db, ceilingAllowed),
    ).resolves.toMatchObject({
      activityEntries: [],
    });
  });

  it("reports an unknown Feedback as not found", async () => {
    await expect(
      getFeedbackConversation(
        input,
        fakeDb({ feedback: null }),
        ceilingAllowed,
      ),
    ).rejects.toThrow(new NotFoundError("Feedback not found."));
  });

  it("refuses a User who is not a Member of the Feedback's Organization", async () => {
    const db = fakeDb({ membership: null });

    await expect(
      getFeedbackConversation(input, db, ceilingAllowed),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
    expect(db.comment.findMany).not.toHaveBeenCalled();
    expect(db.activityEntry.findMany).not.toHaveBeenCalled();
  });
});

describe("getFeedbackConversation, the people an Activity entry cites", () => {
  const sam = {
    id: "user_2",
    name: "Samuel Lee",
    members: [{ id: "member_2" }],
  };
  const robin = { id: "user_3", name: "Robin Park", members: [] };

  function assigneeChange(
    previousAssignee: { id: string | null; name: string } | null,
    newAssignee: { id: string | null; name: string } | null,
  ) {
    return {
      ...storedStatusChange,
      type: "feedback.assignee_changed",
      data: { previousAssignee, newAssignee },
    };
  }

  function commentDeletion(author: {
    kind: string;
    id: string | null;
    name: string;
    clientName?: string;
  }) {
    return {
      ...storedStatusChange,
      type: "feedback.comment_deleted",
      data: { visibility: "internal", author },
    };
  }

  async function readData(entries: unknown[]) {
    const db = fakeDb({ activityEntries: entries, users: [sam, robin] });
    const { activityEntries } = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );
    return activityEntries.map(({ data }) => data);
  }

  it("names a renamed assignee by their current name, with their Member id", async () => {
    await expect(
      readData([assigneeChange(null, { id: "user_2", name: "Sam Lee" })]),
    ).resolves.toEqual([
      {
        previousAssignee: null,
        newAssignee: { memberId: "member_2", name: "Samuel Lee" },
      },
    ]);
  });

  it("names an assignee who left, or whose account is gone, by the kept copy", async () => {
    await expect(
      readData([
        assigneeChange(
          { id: "user_3", name: "Robin P." },
          { id: "user_gone", name: "Deleted user" },
        ),
      ]),
    ).resolves.toEqual([
      {
        previousAssignee: { memberId: null, name: "Robin P." },
        newAssignee: { memberId: null, name: "Deleted user" },
      },
    ]);
  });

  it("names the author of a deleted Comment by their current name", async () => {
    await expect(
      readData([commentDeletion({ kind: "user", id: "user_2", name: "Sam" })]),
    ).resolves.toEqual([
      {
        visibility: "internal",
        author: {
          kind: "user",
          id: "user_2",
          name: "Samuel Lee",
          clientName: null,
        },
      },
    ]);
  });

  it("keeps the MCP client the author of a deleted Comment wrote through", async () => {
    await expect(
      readData([
        commentDeletion({
          kind: "user",
          id: "user_2",
          name: "Sam",
          clientName: "Claude Code",
        }),
      ]),
    ).resolves.toEqual([
      {
        visibility: "internal",
        author: {
          kind: "user",
          id: "user_2",
          name: "Samuel Lee",
          clientName: "Claude Code",
        },
      },
    ]);
  });

  it("keeps the User id and the copy of an author who left, and drops the id of one gone", async () => {
    await expect(
      readData([
        commentDeletion({ kind: "user", id: "user_3", name: "Robin P." }),
        commentDeletion({
          kind: "user",
          id: "user_gone",
          name: "Deleted user",
        }),
        commentDeletion({ kind: "api", id: "token_gone", name: "Old bot" }),
      ]),
    ).resolves.toEqual([
      {
        visibility: "internal",
        author: {
          kind: "user",
          id: "user_3",
          name: "Robin P.",
          clientName: null,
        },
      },
      {
        visibility: "internal",
        author: {
          kind: "user",
          id: null,
          name: "Deleted user",
          clientName: null,
        },
      },
      {
        visibility: "internal",
        author: { kind: "api", id: null, name: "Old bot" },
      },
    ]);
  });

  it("keeps the name and the id a Label had when the entry was written", async () => {
    const labels = {
      added: [{ id: "label_gone", name: "Checkout" }],
      removed: [{ id: "label_1", name: "Bug" }],
    };

    await expect(
      readData([
        {
          ...storedStatusChange,
          type: "feedback.labels_changed",
          data: labels,
        },
      ]),
    ).resolves.toEqual([labels]);
  });

  it("reads the people of many entries in one query per kind of record", async () => {
    const entries = Array.from({ length: 30 }, (_, index) =>
      assigneeChange(
        { id: `user_${index}`, name: "Someone" },
        { id: "user_2", name: "Sam Lee" },
      ),
    );
    const db = fakeDb({ activityEntries: entries, users: [sam] });

    await getFeedbackConversation(input, db, ceilingAllowed);

    expect(db.user.findMany).toHaveBeenCalledTimes(1);
    expect(db.agentToken.findMany).toHaveBeenCalledTimes(1);
  });
});

describe("getFeedbackConversation, whether a Reply emails the Reviewer", () => {
  const withFeedback = (
    patch: {
      origin?: string;
      reviewer?: Partial<typeof storedFeedback.reviewer>;
      video?: typeof storedFeedback.video;
      notifyReviewerOnReply?: boolean;
    } = {},
  ) =>
    fakeDb({
      feedback: {
        ...storedFeedback,
        origin: patch.origin ?? storedFeedback.origin,
        reviewer: { ...storedFeedback.reviewer, ...patch.reviewer },
        video: patch.video ?? null,
        project: {
          ...storedFeedback.project,
          notifyReviewerOnReply: patch.notifyReviewerOnReply ?? true,
        },
      },
    });

  async function readCase(
    db: ReturnType<typeof fakeDb>,
    ceiling = ceilingAllowed,
  ) {
    const { feedback } = await getFeedbackConversation(input, db, ceiling);
    return feedback.replyEmail;
  }

  it("says the Reviewer will be emailed", async () => {
    await expect(readCase(withFeedback())).resolves.toBe("will_email");
  });

  it("says the Reviewer has no email address", async () => {
    await expect(
      readCase(withFeedback({ reviewer: { email: null } })),
    ).resolves.toBe("no_email");
  });

  it("says the Reviewer stopped the emails", async () => {
    const db = withFeedback({
      reviewer: {
        stoppedEmailFingerprints: [
          fingerprintReviewerEmail("jane@example.com"),
        ],
      },
    });

    await expect(readCase(db)).resolves.toBe("emails_stopped");
  });

  it("emails a new address after the previous one stopped the emails", async () => {
    const db = withFeedback({
      reviewer: {
        email: "jane@agency.example",
        stoppedEmailFingerprints: [
          fingerprintReviewerEmail("jane@example.com"),
        ],
      },
    });

    await expect(readCase(db)).resolves.toBe("will_email");
  });

  it("says Reply emails are off for the Project", async () => {
    await expect(
      readCase(withFeedback({ notifyReviewerOnReply: false })),
    ).resolves.toBe("replies_off");
  });

  it("says the Reviewer is deactivated", async () => {
    await expect(
      readCase(withFeedback({ reviewer: { isActive: false } })),
    ).resolves.toBe("reviewer_deactivated");
  });

  it("says the Feedback was imported", async () => {
    await expect(
      readCase(withFeedback({ origin: "import", reviewer: { email: null } })),
    ).resolves.toBe("imported");
  });

  it("says the Reviewer of a Video with a confirmed address will be emailed", async () => {
    const db = withFeedback({
      origin: "video",
      video: { shareTokenHash: "hash_1" },
      reviewer: { videoShareTokenHash: "hash_1" },
    });

    await expect(readCase(db)).resolves.toBe("will_email");
  });

  it("says the Reviewer of a Video has not opened its new Share link", async () => {
    const db = withFeedback({
      origin: "video",
      video: { shareTokenHash: "hash_2" },
      reviewer: { videoShareTokenHash: "hash_1" },
    });

    await expect(readCase(db)).resolves.toBe("share_link_replaced");
  });

  it("says the Reviewer of a Video has no email address only when they have none", async () => {
    await expect(
      readCase(withFeedback({ origin: "video", reviewer: { email: null } })),
    ).resolves.toBe("no_email");
  });

  it("gives the Reviewer of a Video every other reason as for a page", async () => {
    const stopped = withFeedback({
      origin: "video",
      reviewer: {
        stoppedEmailFingerprints: [
          fingerprintReviewerEmail("jane@example.com"),
        ],
      },
    });

    await expect(readCase(stopped)).resolves.toBe("emails_stopped");
    await expect(
      readCase(withFeedback({ origin: "video", notifyReviewerOnReply: false })),
    ).resolves.toBe("replies_off");
    await expect(
      readCase(
        withFeedback({ origin: "video", reviewer: { isActive: false } }),
      ),
    ).resolves.toBe("reviewer_deactivated");
  });

  it("says the Organization's email limit is reached once the Email ceiling is", async () => {
    const ceiling = vi.fn().mockResolvedValue({ allowed: false });

    await expect(readCase(withFeedback(), ceiling)).resolves.toBe(
      "email_ceiling_reached",
    );
    expect(ceiling).toHaveBeenCalledWith("org_1");
  });

  it("does not read the Email ceiling when another reason already stops the email", async () => {
    const ceiling = vi.fn().mockResolvedValue({ allowed: false });

    await expect(
      readCase(withFeedback({ reviewer: { email: null } }), ceiling),
    ).resolves.toBe("no_email");
    expect(ceiling).not.toHaveBeenCalled();
  });

  it("gives every Role the same answer", async () => {
    const asMember = await readCase(fakeDb({ membership: { role: "member" } }));
    const asOwner = await readCase(fakeDb({ membership: { role: "owner" } }));

    expect([asMember, asOwner]).toEqual(["will_email", "will_email"]);
  });
});

describe("getFeedbackConversation, the mark under a Reply", () => {
  const teamReply = {
    ...storedNote,
    id: "reply_1",
    visibility: "reviewer",
    body: "Fixed, please check.",
  };
  const emailedAt = new Date("2026-12-14T12:00:00Z");

  async function readMarks(comments: unknown[]) {
    const conversation = await getFeedbackConversation(
      input,
      fakeDb({ comments }),
      ceilingAllowed,
    );
    return conversation.comments.map(({ id, email, notifiedAt }) => ({
      id,
      email,
      notifiedAt,
    }));
  }

  it("says a Reply of the team was emailed, with the time", async () => {
    await expect(
      readMarks([{ ...teamReply, notifiedAt: emailedAt }]),
    ).resolves.toEqual([
      { id: "reply_1", email: "emailed", notifiedAt: emailedAt },
    ]);
  });

  it("says an email is pending while the window is open", async () => {
    await expect(
      readMarks([{ ...teamReply, notificationPending: true }]),
    ).resolves.toEqual([{ id: "reply_1", email: "pending", notifiedAt: null }]);
  });

  it("says a Reply whose window closed without an email was not emailed", async () => {
    await expect(readMarks([teamReply])).resolves.toEqual([
      { id: "reply_1", email: "not_emailed", notifiedAt: null },
    ]);
  });

  it("marks a Reply written through the API like a Member's", async () => {
    await expect(
      readMarks([
        {
          ...teamReply,
          authorKind: "api",
          authorUserId: null,
          authorUser: null,
          authorTokenId: "token_1",
          notificationPending: true,
        },
      ]),
    ).resolves.toEqual([{ id: "reply_1", email: "pending", notifiedAt: null }]);
  });

  it("puts no mark on an Internal note or on a Reply of the Reviewer", async () => {
    await expect(
      readMarks([
        storedNote,
        {
          ...teamReply,
          id: "reply_2",
          authorKind: "reviewer",
          authorUserId: null,
          authorUser: null,
          authorReviewer: { name: "Jane Client" },
        },
      ]),
    ).resolves.toEqual([
      { id: "comment_1", email: null, notifiedAt: null },
      { id: "reply_2", email: null, notifiedAt: null },
    ]);
  });
});

describe("getFeedbackConversation, Attachments", () => {
  function storedAttachment(
    id: string,
    overrides: Partial<{
      filename: string;
      contentType: string;
      size: number;
      feedbackId: string | null;
      commentId: string | null;
    }> = {},
  ) {
    return {
      id,
      organizationId: "org_1",
      filename: "brief.pdf",
      contentType: "application/pdf",
      size: 120_000,
      state: "ready",
      feedbackId: null,
      commentId: "comment_1",
      comment: { feedbackId: "feedback_1" },
      createdAt: new Date("2026-12-14T10:00:00Z"),
      updatedAt: new Date("2026-12-14T10:00:00Z"),
      ...overrides,
    };
  }

  it("returns a Comment's Attachments with a signed download, an Internal note included", async () => {
    const db = fakeDb({
      comments: [
        {
          ...storedNote,
          attachments: [
            storedAttachment("attachment_1", {
              filename: "mock-up.png",
              contentType: "image/png",
              size: 2_400_000,
            }),
            storedAttachment("attachment_2"),
          ],
        },
      ],
    });

    const { comments } = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(comments[0]?.visibility).toBe("internal");
    expect(comments[0]?.attachments).toEqual([
      {
        id: "attachment_1",
        filename: "mock-up.png",
        contentType: "image/png",
        size: 2_400_000,
        url: "https://storage.test/attachments/org_1/attachment_1/file?expires=3600&download=mock-up.png",
      },
      {
        id: "attachment_2",
        filename: "brief.pdf",
        contentType: "application/pdf",
        size: 120_000,
        url: "https://storage.test/attachments/org_1/attachment_2/file?expires=3600&download=brief.pdf",
      },
    ]);
  });

  it("returns a Comment made of Attachments alone with its empty body", async () => {
    const db = fakeDb({
      comments: [
        {
          ...storedNote,
          body: "",
          attachments: [storedAttachment("attachment_1")],
        },
      ],
    });

    const { comments } = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(comments[0]).toMatchObject({
      body: "",
      attachments: [{ id: "attachment_1", filename: "brief.pdf" }],
    });
  });

  it("returns the Attachments of the Feedback itself", async () => {
    const db = fakeDb({
      feedback: {
        ...storedFeedback,
        origin: "import",
        attachments: [
          storedAttachment("attachment_9", {
            filename: "export.csv",
            contentType: "text/csv",
            size: 800,
            feedbackId: "feedback_1",
            commentId: null,
          }),
        ],
      },
    });

    const { feedback } = await getFeedbackConversation(
      input,
      db,
      ceilingAllowed,
    );

    expect(feedback.attachments).toEqual([
      {
        id: "attachment_9",
        filename: "export.csv",
        contentType: "text/csv",
        size: 800,
        url: "https://storage.test/attachments/org_1/attachment_9/file?expires=3600&download=export.csv",
      },
    ]);
  });
});
