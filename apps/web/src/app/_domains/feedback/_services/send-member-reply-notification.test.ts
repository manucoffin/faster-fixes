import type { MailOptions, Mailer } from "@/lib/mailer/types";
import { describe, expect, it, vi } from "vitest";

import {
  sendMemberReplyNotification,
  type SendMemberReplyNotificationDeps,
} from "./send-member-reply-notification";

type FakeDb = NonNullable<SendMemberReplyNotificationDeps["db"]>;

type StoredComment = {
  id: string;
  feedbackId: string;
  visibility: "internal" | "reviewer";
  body: string;
  createdAt: Date;
  authorKind: "user" | "reviewer" | "api";
  authorUserId: string | null;
  /** Its ready Attachments, oldest first. */
  attachments: { filename: string }[];
};

type StoredMember = {
  id: string;
  organizationId: string;
  userId: string;
  email: string;
  emailOnReviewerReply: boolean;
};

type StoredFeedback = {
  id: string;
  videoId: string | null;
  description: string;
  recordingDurationMs: number | null;
  transcript: null;
  awaitingReplySince: Date | null;
  replyAnsweredAt: Date | null;
  membersNotifiedAt: Date | null;
  assigneeId: string | null;
};

type CommentWhere = {
  feedbackId: string;
  visibility: string;
  authorKind: string;
  createdAt?: { gt: Date };
  authorUserId?: { not: null };
};

type MemberWhere = {
  organizationId: string;
  emailOnReviewerReply: true;
  OR: ({ id: string } | { userId: { in: string[] } })[];
};

const MINUTE = 60 * 1000;
const T0 = new Date("2026-12-15T10:00:00.000Z");
const at = (minutes: number) => new Date(T0.getTime() + minutes * MINUTE);

function comment(
  id: string,
  overrides: Partial<StoredComment> = {},
): StoredComment {
  return {
    id,
    feedbackId: "feedback_1",
    visibility: "reviewer",
    body: `Body of ${id}.`,
    createdAt: at(10),
    authorKind: "reviewer",
    authorUserId: null,
    attachments: [],
    ...overrides,
  };
}

/** A Reply of the team written by a Member, by their User id. */
function teamReply(id: string, userId: string, minutes: number) {
  return comment(id, {
    authorKind: "user",
    authorUserId: userId,
    createdAt: at(minutes),
  });
}

function member(
  id: string,
  userId: string,
  organizationId = "org_1",
  emailOnReviewerReply = true,
) {
  return {
    id,
    organizationId,
    userId,
    email: `${userId}@acme.test`,
    emailOnReviewerReply,
  } satisfies StoredMember;
}

/**
 * The Feedback `feedback_1`, Awaiting reply since its Reviewer's first Reply,
 * with its Comments and the Members of the Organizations, and a mailer that
 * collects what it is handed.
 */
function fakeWorld({
  comments = [comment("reply_1")],
  members = [member("member_paul", "user_paul")],
  feedback: overrides = {},
  feedbackGone = false,
}: {
  comments?: StoredComment[];
  members?: StoredMember[];
  feedback?: Partial<StoredFeedback>;
  feedbackGone?: boolean;
} = {}) {
  const feedback: StoredFeedback = {
    id: "feedback_1",
    videoId: null,
    description: "The checkout button is hidden on mobile.",
    recordingDurationMs: null,
    transcript: null,
    awaitingReplySince: at(10),
    replyAnsweredAt: null,
    membersNotifiedAt: null,
    assigneeId: "member_paul",
    ...overrides,
  };
  const comments_ = [...comments];
  const members_ = [...members];
  const sent: MailOptions[] = [];
  const emailCeilingUnitCreate = vi.fn();

  const db = {
    feedback: {
      findUnique: vi.fn(async () =>
        feedbackGone
          ? null
          : {
              ...feedback,
              reviewer: { name: "Marie Client" },
              project: {
                name: "Marketing site",
                organizationId: "org_1",
                organization: { name: "Acme Studio" },
              },
            },
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { OR: { membersNotifiedAt: null | { lt: Date } }[] };
          data: { membersNotifiedAt: Date };
        }) => {
          const current = feedback.membersNotifiedAt;
          const matches = where.OR.some(({ membersNotifiedAt: condition }) =>
            condition === null
              ? current === null
              : current !== null && current < condition.lt,
          );
          if (!matches) return { count: 0 };
          feedback.membersNotifiedAt = data.membersNotifiedAt;
          return { count: 1 };
        },
      ),
    },
    comment: {
      findMany: vi.fn(
        async ({
          where,
          distinct,
        }: {
          where: CommentWhere;
          distinct?: string[];
        }) => {
          const rows = comments_
            .filter(
              (row) =>
                row.feedbackId === where.feedbackId &&
                row.visibility === where.visibility &&
                row.authorKind === where.authorKind &&
                (where.createdAt === undefined ||
                  row.createdAt > where.createdAt.gt) &&
                (where.authorUserId === undefined || row.authorUserId !== null),
            )
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
          if (!distinct) return rows;
          const userIds = [...new Set(rows.map((row) => row.authorUserId))];
          return userIds.map((authorUserId) => ({ authorUserId }));
        },
      ),
    },
    member: {
      findMany: vi.fn(async ({ where }: { where: MemberWhere }) =>
        members_
          .filter(
            (row) =>
              row.organizationId === where.organizationId &&
              row.emailOnReviewerReply === where.emailOnReviewerReply &&
              where.OR.some((condition) =>
                "id" in condition
                  ? row.id === condition.id
                  : condition.userId.in.includes(row.userId),
              ),
          )
          .map((row) => ({ user: { email: row.email } })),
      ),
    },
    emailCeilingUnit: { create: emailCeilingUnitCreate },
  };

  const mail: Mailer = {
    emails: {
      send: vi.fn(async (options: MailOptions) => {
        sent.push(options);
      }),
    },
  } as unknown as Mailer;

  return {
    feedback,
    comments: comments_,
    members: members_,
    sent,
    emailCeilingUnitCreate,
    /** Closes the window of the email to Members on `feedback_1`. */
    closeWindow: () =>
      sendMemberReplyNotification(
        { feedbackId: "feedback_1" },
        {
          db: db as unknown as FakeDb,
          mail,
          baseUrl: "https://app.example.com",
        },
      ),
  };
}

describe("sendMemberReplyNotification", () => {
  it("emails the assignee when the Reviewer replies", async () => {
    const world = fakeWorld();

    await expect(world.closeWindow()).resolves.toMatchObject({ sent: true });

    expect(world.sent).toHaveLength(1);
    const [email] = world.sent;
    expect(email?.to).toBe("user_paul@acme.test");
    expect(email?.subject).toBe("Marie Client replied on Marketing site");
    expect(email?.from).toMatch(/^"Faster Fixes" <[^<>]+>$/);
    expect(email?.replyTo).toBeUndefined();
    expect(email?.body).toContain("Body of reply_1.");
    expect(email?.body).toContain("The checkout button is hidden on mobile.");
    expect(email?.body).toContain(
      "https://app.example.com/inbox?feedbackId=feedback_1",
    );
    expect(email?.text).toContain("Body of reply_1.");
  });

  it("emails a Member who wrote a Reply on the Feedback, not one who wrote only an Internal note", async () => {
    const world = fakeWorld({
      feedback: { assigneeId: null, awaitingReplySince: at(10) },
      comments: [
        teamReply("team_1", "user_lea", 1),
        comment("note_1", {
          visibility: "internal",
          authorKind: "user",
          authorUserId: "user_tom",
          createdAt: at(2),
        }),
        comment("reply_1"),
      ],
      members: [
        member("member_lea", "user_lea"),
        member("member_tom", "user_tom"),
      ],
    });

    await world.closeWindow();

    expect(world.sent.map((email) => email.to)).toEqual(["user_lea@acme.test"]);
  });

  it("emails the assignee and the Reply authors once each, in separate emails", async () => {
    const world = fakeWorld({
      comments: [
        teamReply("team_1", "user_paul", 1),
        teamReply("team_2", "user_lea", 2),
        comment("reply_1"),
      ],
      feedback: { replyAnsweredAt: at(2) },
      members: [
        member("member_paul", "user_paul"),
        member("member_lea", "user_lea"),
      ],
    });

    await world.closeWindow();

    expect(world.sent.map((email) => email.to).sort()).toEqual([
      "user_lea@acme.test",
      "user_paul@acme.test",
    ]);
  });

  it("emails nobody when the Feedback has no assignee and no Member among its Reply authors", async () => {
    const world = fakeWorld({
      feedback: { assigneeId: null },
      members: [member("member_paul", "user_paul")],
    });

    await expect(world.closeWindow()).resolves.toEqual({
      sent: false,
      reason: "no_recipient",
    });
    expect(world.sent).toEqual([]);
  });

  it("sends several Replies of one window in one email, oldest first", async () => {
    const world = fakeWorld({
      comments: [
        comment("reply_2", { createdAt: at(14) }),
        comment("reply_1", { createdAt: at(10) }),
      ],
    });

    await expect(world.closeWindow()).resolves.toMatchObject({
      sent: true,
      replyCount: 2,
    });

    expect(world.sent).toHaveLength(1);
    const body = world.sent[0]?.body ?? "";
    expect(body).toContain("Marie Client sent 2 replies on Marketing site");
    expect(body.indexOf("Body of reply_1.")).toBeLessThan(
      body.indexOf("Body of reply_2."),
    );
  });

  it("renders a Reply from Markdown", async () => {
    const world = fakeWorld({
      comments: [comment("reply_1", { body: "Still broken on **Chrome**." })],
    });

    await world.closeWindow();

    expect(world.sent[0]?.body).toContain("<strong>Chrome</strong>");
  });

  it("names the Attachments of a Reviewer's Reply under its text, never attaching a file nor writing a URL", async () => {
    const world = fakeWorld({
      comments: [
        comment("reply_1", {
          body: "Here is the brief.",
          attachments: [{ filename: "brief.pdf" }, { filename: "logo.png" }],
        }),
      ],
    });

    await world.closeWindow();

    const email = world.sent[0];
    const body = email?.body ?? "";
    expect(body).toContain("2 attached files:");
    expect(body.indexOf("Here is the brief.")).toBeLessThan(
      body.indexOf("brief.pdf"),
    );
    expect(body.indexOf("brief.pdf")).toBeLessThan(body.indexOf("logo.png"));
    expect(email?.text).toContain("brief.pdf");
    expect(email?.text).toContain("logo.png");
    expect(email).not.toHaveProperty("attachments");
    expect(body).not.toMatch(/\/storage\/|X-Amz-Signature/);
  });

  it("renders a Reply of files alone without an empty paragraph", async () => {
    const world = fakeWorld({
      comments: [
        comment("reply_1", {
          body: "",
          attachments: [{ filename: "export.csv" }],
        }),
      ],
    });

    await world.closeWindow();

    const body = world.sent[0]?.body ?? "";
    expect(body).toContain("1 attached file:");
    expect(body).toContain("export.csv");
    expect(body).not.toMatch(/<p[^>]*>\s*<\/p>/);
  });

  it("sends nothing when the Feedback is no longer Awaiting reply", async () => {
    const world = fakeWorld({
      feedback: { awaitingReplySince: null, replyAnsweredAt: at(12) },
    });

    await expect(world.closeWindow()).resolves.toEqual({
      sent: false,
      reason: "not_awaiting_reply",
    });
    expect(world.sent).toEqual([]);
  });

  it("sends nothing when the Feedback is gone", async () => {
    const world = fakeWorld({ feedbackGone: true });

    await expect(world.closeWindow()).resolves.toEqual({
      sent: false,
      reason: "feedback_gone",
    });
    expect(world.sent).toEqual([]);
  });

  it("sends nothing to a recipient who left the Organization", async () => {
    const world = fakeWorld({
      comments: [teamReply("team_1", "user_lea", 1), comment("reply_1")],
      feedback: { assigneeId: null, replyAnsweredAt: at(1) },
      // Léa is now a Member of another Organization only.
      members: [member("member_lea_elsewhere", "user_lea", "org_2")],
    });

    await world.closeWindow();

    expect(world.sent).toEqual([]);
  });

  it("sends nothing to a Member whose switch is off", async () => {
    const world = fakeWorld({
      comments: [teamReply("team_1", "user_lea", 1), comment("reply_1")],
      feedback: { replyAnsweredAt: at(1) },
      members: [
        member("member_paul", "user_paul", "org_1", false),
        member("member_lea", "user_lea"),
      ],
    });

    await world.closeWindow();

    expect(world.sent.map((email) => email.to)).toEqual(["user_lea@acme.test"]);
  });

  it("reads the switch as the window closes, so a Member who turned it off during the window receives nothing", async () => {
    const world = fakeWorld();
    // The Reply was posted while the switch was on; Paul turns it off before
    // the window closes.
    const paul = world.members.find((row) => row.id === "member_paul");
    if (paul) paul.emailOnReviewerReply = false;

    await expect(world.closeWindow()).resolves.toEqual({
      sent: false,
      reason: "no_recipient",
    });
    expect(world.sent).toEqual([]);
  });

  it("follows the switch of the Organization of the Feedback, not another one", async () => {
    const world = fakeWorld({
      members: [
        member("member_paul", "user_paul"),
        member("member_paul_elsewhere", "user_paul", "org_2", false),
      ],
    });

    await world.closeWindow();

    expect(world.sent.map((email) => email.to)).toEqual([
      "user_paul@acme.test",
    ]);
  });

  it("links to the Notifications section from its footer", async () => {
    const world = fakeWorld();

    await world.closeWindow();

    const email = world.sent[0];
    expect(email?.body).toContain(
      "https://app.example.com/organization?tab=notifications",
    );
    expect(email?.body).toContain("Acme Studio");
    expect(email?.text).toContain(
      "https://app.example.com/organization?tab=notifications",
    );
  });

  it("does not announce a Reply already announced", async () => {
    const world = fakeWorld();

    await world.closeWindow();
    await expect(world.closeWindow()).resolves.toEqual({
      sent: false,
      reason: "nothing_new",
    });

    expect(world.sent).toHaveLength(1);
  });

  it("announces only the Replies written after the last email", async () => {
    const world = fakeWorld();
    await world.closeWindow();

    world.comments.push(comment("reply_2", { createdAt: at(40) }));
    await world.closeWindow();

    expect(world.sent).toHaveLength(2);
    expect(world.sent[1]?.body).toContain("Body of reply_2.");
    expect(world.sent[1]?.body).not.toContain("Body of reply_1.");
  });

  it("sends a Member assigned later nothing for earlier Replies", async () => {
    // The window closed with no one to email: the time moves all the same.
    const world = fakeWorld({ feedback: { assigneeId: null } });
    await world.closeWindow();

    world.feedback.assigneeId = "member_paul";
    await expect(world.closeWindow()).resolves.toEqual({
      sent: false,
      reason: "nothing_new",
    });

    expect(world.sent).toEqual([]);
  });

  it("does not announce Replies the team already answered", async () => {
    const world = fakeWorld({
      comments: [
        comment("reply_1", { createdAt: at(10) }),
        teamReply("team_1", "user_paul", 12),
        comment("reply_2", { createdAt: at(14) }),
      ],
      feedback: { replyAnsweredAt: at(12), awaitingReplySince: at(14) },
    });

    await world.closeWindow();

    expect(world.sent[0]?.body).toContain("Body of reply_2.");
    expect(world.sent[0]?.body).not.toContain("Body of reply_1.");
  });

  it("does not count against the Email ceiling", async () => {
    const world = fakeWorld();

    await world.closeWindow();

    expect(world.sent).toHaveLength(1);
    expect(world.emailCeilingUnitCreate).not.toHaveBeenCalled();
  });

  it("opens a video Feedback on its Video page", async () => {
    const world = fakeWorld({ feedback: { videoId: "video_1" } });

    await world.closeWindow();

    expect(world.sent[0]?.body).toContain(
      "https://app.example.com/videos/video_1?feedbackId=feedback_1",
    );
  });
});
