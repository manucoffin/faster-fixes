import {
  buildStopLink,
  fingerprintReviewerEmail,
} from "@/app/_domains/project";
import { generateShareLinkSecret } from "@/app/_domains/video";
import { APP_URL } from "@/app/_constants/app";
import type { MailOptions, Mailer } from "@/lib/mailer/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildFeedbackLinkUrl } from "../_helpers/feedback-link";
import {
  sendReviewerNotification,
  type SendReviewerNotificationDeps,
} from "./send-reviewer-notification";

type FakeDb = NonNullable<SendReviewerNotificationDeps["db"]>;

type StoredComment = {
  id: string;
  feedbackId: string;
  visibility: "internal" | "reviewer";
  body: string;
  createdAt: Date;
  authorKind: "user" | "reviewer" | "api";
  authorName: string;
  authorUser: { name: string } | null;
  authorReviewer: { name: string } | null;
  notificationPending: boolean;
  notifiedAt: Date | null;
  /** Its ready Attachments, oldest first. */
  attachments: { filename: string }[];
};

type StoredFeedback = {
  id: string;
  reviewerId: string;
  status: string;
  resolutionNoticePending: boolean;
  origin: string;
  videoId: string | null;
  description: string;
  recordingDurationMs: number | null;
  transcript: null;
  createdAt: Date;
};

type FeedbackWhere = {
  id?: string | { not?: string; in?: string[] };
  reviewerId?: string;
  status?: string;
  resolutionNoticePending?: boolean;
  comments?: { none: { notificationPending: boolean } };
};

type FakeReviewer = {
  id: string;
  isActive: boolean;
  email: string | null;
  stoppedEmailFingerprints: string[];
  linkGeneration: string;
  /** When the Reviewer confirmed the address themself, on the page. */
  emailConfirmedAt: Date | null;
  /** An address the Reviewer typed on the card and has not confirmed yet. */
  pendingEmail?: string | null;
  /** The Share link a Reviewer of a Video last came through. */
  videoShareTokenHash?: string | null;
};

const NOW = new Date("2026-12-15T12:00:00.000Z");
const MINUTE = 60 * 1000;

function reply(
  id: string,
  overrides: Partial<StoredComment> = {},
): StoredComment {
  return {
    id,
    feedbackId: "feedback_1",
    visibility: "reviewer",
    body: `Body of ${id}.`,
    createdAt: new Date(NOW.getTime() - 5 * MINUTE),
    authorKind: "user",
    authorName: "Paul Martin",
    authorUser: { name: "Paul Martin" },
    authorReviewer: null,
    notificationPending: true,
    notifiedAt: null,
    attachments: [],
    ...overrides,
  };
}

function storedFeedback(
  id: string,
  overrides: Partial<StoredFeedback> = {},
): StoredFeedback {
  return {
    id,
    reviewerId: "reviewer_1",
    status: "in_progress",
    resolutionNoticePending: false,
    origin: "widget",
    videoId: null,
    description: `Description of ${id}.`,
    recordingDurationMs: null,
    transcript: null,
    createdAt: new Date(NOW.getTime() - 60 * MINUTE),
    ...overrides,
  };
}

/** A Feedback that became resolved during the window. */
function resolvedFeedback(
  id: string,
  overrides: Partial<StoredFeedback> = {},
): StoredFeedback {
  return storedFeedback(id, {
    status: "resolved",
    resolutionNoticePending: true,
    ...overrides,
  });
}

/**
 * The Feedback `feedback_1` and the Reviewer's other Feedback, with their
 * Reviewer, Project and Comments, a mailer that collects and the Email
 * ceiling, with every unit it counts.
 */
function fakeWorld({
  comments = [reply("comment_1")],
  reviewer: reviewerOverrides = {},
  feedback: feedbackOverrides = {},
  otherFeedback = [],
  notifyReviewerOnReply = true,
  notifyReviewerOnResolved = true,
  emailCeilingReached = false,
  feedbackGone = false,
  stopped = false,
  video = null,
}: {
  comments?: StoredComment[];
  reviewer?: Partial<FakeReviewer>;
  feedback?: Partial<StoredFeedback>;
  /** The Reviewer's other Feedback, or another Reviewer's. */
  otherFeedback?: StoredFeedback[];
  notifyReviewerOnReply?: boolean;
  notifyReviewerOnResolved?: boolean;
  emailCeilingReached?: boolean;
  feedbackGone?: boolean;
  /** Whether the Reviewer's address used the Stop link. */
  stopped?: boolean;
  /** The Video `feedback_1` is about, `null` once deleted or for a page. */
  video?: {
    title: string;
    shareTokenEncrypted: string;
    shareTokenHash: string;
  } | null;
} = {}) {
  const table = [...comments];
  const feedbackTable = [
    ...(feedbackGone
      ? []
      : [
          storedFeedback("feedback_1", {
            description: "The checkout button is hidden on mobile.",
            ...feedbackOverrides,
          }),
        ]),
    ...otherFeedback,
  ];
  const reviewer: FakeReviewer = {
    id: "reviewer_1",
    isActive: true,
    email: "marie@example.com",
    stoppedEmailFingerprints: stopped
      ? [fingerprintReviewerEmail("marie@example.com")]
      : [],
    linkGeneration: "gen_1",
    emailConfirmedAt: null,
    ...reviewerOverrides,
  };
  const state = {
    notifyReviewerOnReply,
    notifyReviewerOnResolved,
    emailCeilingReached,
  };

  const matchesFeedback = (row: StoredFeedback, where: FeedbackWhere) => {
    const { id } = where;
    const idMatches =
      id === undefined ||
      (typeof id === "string"
        ? row.id === id
        : (id.not === undefined || row.id !== id.not) &&
          (id.in === undefined || id.in.includes(row.id)));
    return (
      idMatches &&
      (where.reviewerId === undefined || row.reviewerId === where.reviewerId) &&
      (where.status === undefined || row.status === where.status) &&
      (where.resolutionNoticePending === undefined ||
        row.resolutionNoticePending === where.resolutionNoticePending) &&
      (where.comments === undefined ||
        !table.some(
          (comment) =>
            comment.feedbackId === row.id &&
            comment.notificationPending ===
              where.comments?.none.notificationPending,
        ))
    );
  };
  const pick = (row: StoredFeedback, select: Record<string, unknown>) =>
    Object.fromEntries(
      Object.keys(select).map((key) => [key, row[key as keyof StoredFeedback]]),
    );

  const matches = (
    row: StoredComment,
    where: {
      id?: { in: string[] };
      feedbackId?: string;
      notificationPending?: boolean;
      visibility?: string;
      notifiedAt?: null;
    },
  ) =>
    (where.id === undefined || where.id.in.includes(row.id)) &&
    (where.feedbackId === undefined || row.feedbackId === where.feedbackId) &&
    (where.notificationPending === undefined ||
      row.notificationPending === where.notificationPending) &&
    (where.visibility === undefined || row.visibility === where.visibility) &&
    (where.notifiedAt === undefined || row.notifiedAt === null);

  const db = {
    feedback: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const row = feedbackTable.find((stored) => stored.id === where.id);
        return row
          ? {
              ...row,
              video,
              reviewer,
              project: {
                name: "Marketing site",
                notifyReviewerOnReply: state.notifyReviewerOnReply,
                notifyReviewerOnResolved: state.notifyReviewerOnResolved,
                organizationId: "org_1",
                organization: { name: "Acme" },
              },
            }
          : null;
      }),
      updateManyAndReturn: vi.fn(
        async ({
          where,
          data,
          select,
        }: {
          where: FeedbackWhere;
          data: Partial<StoredFeedback>;
          select: Record<string, unknown>;
        }) => {
          const rows = feedbackTable.filter((row) =>
            matchesFeedback(row, where),
          );
          rows.forEach((row) => Object.assign(row, data));
          return rows.map((row) => pick(row, select));
        },
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: FeedbackWhere;
          data: Partial<StoredFeedback>;
        }) => {
          const rows = feedbackTable.filter((row) =>
            matchesFeedback(row, where),
          );
          rows.forEach((row) => Object.assign(row, data));
          return { count: rows.length };
        },
      ),
      findMany: vi.fn(async ({ where }: { where: FeedbackWhere }) =>
        feedbackTable
          .filter((row) => matchesFeedback(row, where))
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
      ),
    },
    comment: {
      updateManyAndReturn: vi.fn(
        async ({
          where,
          data,
        }: {
          where: Parameters<typeof matches>[1];
          data: Partial<StoredComment>;
        }) => {
          const rows = table.filter((row) => matches(row, where));
          rows.forEach((row) => Object.assign(row, data));
          return rows.map((row) => ({ id: row.id }));
        },
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: Parameters<typeof matches>[1];
          data: Partial<StoredComment>;
        }) => {
          const rows = table.filter((row) => matches(row, where));
          rows.forEach((row) => Object.assign(row, data));
          return { count: rows.length };
        },
      ),
      findMany: vi.fn(
        async ({ where }: { where: Parameters<typeof matches>[1] }) =>
          table
            .filter((row) => matches(row, where))
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
      ),
    },
  } as unknown as FakeDb;

  const sent: MailOptions[] = [];
  const failures: Error[] = [];
  const mail: Mailer = {
    emails: {
      send: async (options) => {
        const failure = failures.shift();
        if (failure) throw failure;
        sent.push(options);
        return { success: true, message: "sent" };
      },
    },
  };
  const units: string[] = [];
  const announcements: string[] = [];

  const deps: SendReviewerNotificationDeps = {
    db,
    mail,
    now: () => NOW,
    readEmailCeiling: async () => ({ allowed: !state.emailCeilingReached }),
    recordUnit: async (organizationId) => {
      units.push(organizationId);
    },
    announceCeilingReached: async (organizationId) => {
      announcements.push(organizationId);
    },
  };

  return {
    table,
    feedbackTable,
    reviewer,
    state,
    sent,
    failures,
    units,
    announcements,
    close: (feedbackId = "feedback_1") =>
      sendReviewerNotification({ feedbackId }, deps),
  };
}

describe("sendReviewerNotification", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
    vi.stubEnv("INSTANCE_NAME", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("emails the Reviewer the Reply of the team once the window closes", async () => {
    const world = fakeWorld({
      comments: [
        reply("comment_1", { body: "Fixed on **Safari**, can you check?" }),
      ],
    });

    const result = await world.close();

    expect(result).toEqual({ sent: true, replyCount: 1, resolvedCount: 0 });
    expect(world.sent).toHaveLength(1);
    const email = world.sent[0];
    expect(email?.to).toBe("marie@example.com");
    expect(email?.from).toMatch(/^"Acme via Faster Fixes" </);
    expect(email?.subject).toBe(
      "Acme replied to your feedback on Marketing site",
    );
    expect(email).not.toHaveProperty("replyTo");
    expect(email?.body).toContain("<strong>Safari</strong>");
    expect(email?.body).toContain("Paul Martin");
    expect(email?.body).toContain("The checkout button is hidden on mobile.");
    expect(email?.body).toContain(
      buildFeedbackLinkUrl({
        feedbackId: "feedback_1",
        reviewerId: "reviewer_1",
        linkGeneration: "gen_1",
      }),
    );
    expect(email?.body).toContain("Answers to this email are not read");
    expect(world.units).toEqual(["org_1"]);
  });

  it("carries the Stop link, its headers, the privacy notice and a plain-text part, never the Reviewer token", async () => {
    const world = fakeWorld();

    await world.close();

    const email = world.sent[0];
    const stopUrl = buildStopLink("reviewer_1").url;
    expect(email?.headers).toEqual({
      "List-Unsubscribe": `<${stopUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
    expect(email?.body).toContain(stopUrl);
    expect(email?.body).toMatch(/privacy/i);
    expect(email?.text).toContain("Body of comment_1.");
    expect(email?.text).toContain(stopUrl);
    expect(email?.text).not.toContain("<html");
    expect(email?.body).not.toContain("ff_token");
    expect(email?.text).not.toContain("ff_token");
  });

  it("sends several Replies of one window in one email, oldest first", async () => {
    const world = fakeWorld({
      comments: [
        reply("comment_2", {
          body: "Second answer.",
          createdAt: new Date(NOW.getTime() - 2 * MINUTE),
        }),
        reply("comment_1", {
          body: "First answer.",
          createdAt: new Date(NOW.getTime() - 9 * MINUTE),
        }),
      ],
    });

    const result = await world.close();

    expect(result).toEqual({ sent: true, replyCount: 2, resolvedCount: 0 });
    expect(world.sent).toHaveLength(1);
    const text = world.sent[0]?.text ?? "";
    expect(text.indexOf("First answer.")).toBeLessThan(
      text.indexOf("Second answer."),
    );
    expect(world.units).toEqual(["org_1"]);
  });

  it("names the Attachments of a Reply under its text, never attaching a file nor writing a URL", async () => {
    const world = fakeWorld({
      comments: [
        reply("comment_1", {
          body: "The corrected mock-up and the export.",
          attachments: [{ filename: "mockup.png" }, { filename: "export.csv" }],
        }),
      ],
    });

    await world.close();

    const email = world.sent[0];
    const body = email?.body ?? "";
    expect(body).toContain("2 attached files:");
    expect(body.indexOf("The corrected mock-up and the export.")).toBeLessThan(
      body.indexOf("mockup.png"),
    );
    expect(body.indexOf("mockup.png")).toBeLessThan(body.indexOf("export.csv"));
    expect(email?.text).toContain("mockup.png");
    expect(email?.text).toContain("export.csv");
    expect(email).not.toHaveProperty("attachments");
    expect(body).not.toMatch(/\/storage\/|X-Amz-Signature/);
  });

  it("renders a Reply of files alone without an empty paragraph", async () => {
    const world = fakeWorld({
      comments: [
        reply("comment_1", {
          body: "",
          attachments: [{ filename: "report.pdf" }],
        }),
      ],
    });

    const result = await world.close();

    expect(result).toEqual({ sent: true, replyCount: 1, resolvedCount: 0 });
    const body = world.sent[0]?.body ?? "";
    expect(body).toContain("1 attached file:");
    expect(body).toContain("report.pdf");
    expect(body).not.toMatch(/<p[^>]*>\s*<\/p>/);
  });

  it("sends a Reply edited during the window in its last state, and leaves out a deleted one", async () => {
    const world = fakeWorld({
      comments: [reply("comment_1"), reply("comment_2")],
    });
    // Both happen before the window closes.
    world.table[0]!.body = "Edited answer.";
    world.table.splice(1, 1);

    await world.close();

    expect(world.sent[0]?.text).toContain("Edited answer.");
    expect(world.sent[0]?.text).not.toContain("Body of comment_2.");
  });

  it("sends nothing when every pending Reply was deleted", async () => {
    const world = fakeWorld({ comments: [] });

    await expect(world.close()).resolves.toEqual({
      sent: false,
      reason: "nothing_pending",
    });
    expect(world.sent).toEqual([]);
    expect(world.units).toEqual([]);
  });

  it("ignores Comments that are not pending: an Internal note, the Reviewer's own Reply, a Reply already announced", async () => {
    const world = fakeWorld({
      comments: [
        reply("note", { visibility: "internal", notificationPending: false }),
        reply("own", {
          authorKind: "reviewer",
          authorReviewer: { name: "Marie" },
          notificationPending: false,
        }),
        reply("old", { notificationPending: false, notifiedAt: NOW }),
      ],
    });

    await expect(world.close()).resolves.toEqual({
      sent: false,
      reason: "nothing_pending",
    });
    expect(world.sent).toEqual([]);
  });

  it("emails a Reviewer changing address at the confirmed one until the new one is confirmed", async () => {
    const world = fakeWorld({
      reviewer: { pendingEmail: "marie.new@example.com" },
    });

    await world.close();

    expect(world.sent.map((email) => email.to)).toEqual(["marie@example.com"]);
  });

  it("signs a Reply written through an API token with the Organization's name", async () => {
    const world = fakeWorld({
      comments: [
        reply("comment_1", {
          authorKind: "api",
          authorName: "Release bot",
          authorUser: null,
        }),
      ],
    });

    await world.close();

    const body = world.sent[0]?.body ?? "";
    expect(body).not.toContain("Release bot");
    expect(world.sent[0]?.text).toMatch(/^Acme$/m);
  });

  it("sets the notified time of each Reply that went out, once", async () => {
    const world = fakeWorld({
      comments: [reply("comment_1"), reply("comment_2")],
    });

    await world.close();
    const second = await world.close();

    expect(second).toEqual({ sent: false, reason: "nothing_pending" });
    expect(world.sent).toHaveLength(1);
    expect(world.table.map((row) => row.notifiedAt)).toEqual([NOW, NOW]);
    expect(world.table.every((row) => !row.notificationPending)).toBe(true);
  });

  it("gives the marks back when the mailer fails, so the retry sends them", async () => {
    const world = fakeWorld();
    world.failures.push(new Error("mailer down"));

    await expect(world.close()).rejects.toThrow("mailer down");
    expect(world.table[0]?.notificationPending).toBe(true);
    expect(world.table[0]?.notifiedAt).toBeNull();
    expect(world.units).toEqual([]);

    await expect(world.close()).resolves.toEqual({
      sent: true,
      replyCount: 1,
      resolvedCount: 0,
    });
    expect(world.sent).toHaveLength(1);
  });

  it("sends nothing when the Feedback is gone", async () => {
    const world = fakeWorld({ feedbackGone: true });

    await expect(world.close()).resolves.toEqual({
      sent: false,
      reason: "feedback_gone",
    });
    expect(world.sent).toEqual([]);
  });

  describe("each reason nothing is sent clears the marks, and nothing goes out once it goes away", () => {
    it.each([
      [
        "a deactivated Reviewer",
        { reviewer: { isActive: false } },
        "reviewer_unreachable",
        (world: ReturnType<typeof fakeWorld>) => {
          world.reviewer.isActive = true;
        },
      ],
      [
        "a Reviewer with no address",
        { reviewer: { email: null } },
        "reviewer_unreachable",
        (world: ReturnType<typeof fakeWorld>) => {
          world.reviewer.email = "marie@example.com";
        },
      ],
      [
        "a Reviewer who used the Stop link",
        { stopped: true },
        "reviewer_unreachable",
        (world: ReturnType<typeof fakeWorld>) => {
          world.reviewer.email = "marie@new.example.com";
        },
      ],
      [
        "an imported Feedback",
        { feedback: { origin: "import" } },
        "feedback_imported",
        () => {},
      ],
      [
        "a Feedback about a Video that was deleted",
        { feedback: { videoId: "video_1" } },
        "share_link_unavailable",
        () => {},
      ],
      [
        "Reply emails off for the Project",
        { notifyReviewerOnReply: false },
        "replies_off",
        (world: ReturnType<typeof fakeWorld>) => {
          world.state.notifyReviewerOnReply = true;
        },
      ],
      [
        "the Email ceiling reached",
        { emailCeilingReached: true },
        "email_ceiling_reached",
        (world: ReturnType<typeof fakeWorld>) => {
          world.state.emailCeilingReached = false;
        },
      ],
    ] as const)("%s", async (_, setup, reason, lift) => {
      const world = fakeWorld(setup);

      await expect(world.close()).resolves.toEqual({ sent: false, reason });
      expect(world.sent).toEqual([]);
      expect(world.units).toEqual([]);
      expect(world.table[0]?.notificationPending).toBe(false);
      expect(world.table[0]?.notifiedAt).toBeNull();

      lift(world);
      await expect(world.close()).resolves.toEqual({
        sent: false,
        reason: "nothing_pending",
      });
      expect(world.sent).toEqual([]);
    });
  });

  it("announces the Email ceiling to the owners when it drops an email, and only then", async () => {
    const reached = fakeWorld({ emailCeilingReached: true });
    await reached.close();
    expect(reached.announcements).toEqual(["org_1"]);

    const unreachable = fakeWorld({ notifyReviewerOnReply: false });
    await unreachable.close();
    expect(unreachable.announcements).toEqual([]);
  });

  describe("a Feedback about a Video", () => {
    function videoWorld(setup: Parameters<typeof fakeWorld>[0] = {}) {
      const shareLink = generateShareLinkSecret();
      const world = fakeWorld({
        ...setup,
        reviewer: {
          emailConfirmedAt: NOW,
          videoShareTokenHash: shareLink.hash,
          ...setup.reviewer,
        },
        feedback: { origin: "video", videoId: "video_1", ...setup.feedback },
        video: {
          title: "Homepage cut v2",
          shareTokenEncrypted: shareLink.encrypted,
          shareTokenHash: shareLink.hash,
        },
      });
      const pageOf = (feedbackId: string) =>
        `${APP_URL}/review/${shareLink.secret}?feedback=${feedbackId}`;
      return { ...world, pageOf };
    }

    it("emails the Reply of the team with the Share link page opened on the Feedback", async () => {
      const world = videoWorld();

      await expect(world.close()).resolves.toEqual({
        sent: true,
        replyCount: 1,
        resolvedCount: 0,
      });
      expect(world.sent).toHaveLength(1);
      const email = world.sent[0];
      expect(email?.to).toBe("marie@example.com");
      expect(email?.from).toMatch(/^"Acme via Faster Fixes" </);
      expect(email?.subject).toBe(
        "Acme replied to your feedback on Homepage cut v2",
      );
      expect(email?.body).toContain(world.pageOf("feedback_1"));
      expect(email?.text).toContain(world.pageOf("feedback_1"));
      expect(email?.text).toContain("Your feedback on Homepage cut v2");
      expect(email?.body).not.toContain("Marketing site");
      expect(world.units).toEqual(["org_1"]);
    });

    it("carries the Stop link, its headers and the privacy notice, and neither the Reviewer token nor a Feedback link", async () => {
      const world = videoWorld();

      await world.close();

      const email = world.sent[0];
      const stopUrl = buildStopLink("reviewer_1").url;
      expect(email?.headers).toEqual({
        "List-Unsubscribe": `<${stopUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      });
      expect(email?.body).toContain(stopUrl);
      expect(email?.body).toMatch(/privacy/i);
      expect(email?.body).toContain("you asked for replies on Homepage cut v2");
      const feedbackLink = buildFeedbackLinkUrl({
        feedbackId: "feedback_1",
        reviewerId: "reviewer_1",
        linkGeneration: "gen_1",
      });
      for (const part of [email?.body, email?.text]) {
        expect(part).not.toContain(feedbackLink);
        expect(part).not.toContain("/feedback/");
        expect(part).not.toContain("ff_token");
        expect(part).not.toContain("gen_1");
      }
    });

    it("emails a resolution when the Project sends those", async () => {
      const world = videoWorld({
        comments: [],
        feedback: { status: "resolved", resolutionNoticePending: true },
      });

      await expect(world.close()).resolves.toEqual({
        sent: true,
        replyCount: 0,
        resolvedCount: 1,
      });
      expect(world.sent[0]?.subject).toBe(
        "Acme resolved your feedback on Homepage cut v2",
      );
      expect(world.sent[0]?.body).toContain(world.pageOf("feedback_1"));
    });

    it("lists several resolutions of the Reviewer in one email, each opening the page at its own Feedback", async () => {
      const world = videoWorld({
        comments: [],
        feedback: { status: "resolved", resolutionNoticePending: true },
        otherFeedback: [
          resolvedFeedback("feedback_2", {
            origin: "video",
            videoId: "video_1",
            createdAt: new Date(NOW.getTime() - 50 * MINUTE),
          }),
        ],
      });

      await expect(world.close()).resolves.toEqual({
        sent: true,
        replyCount: 0,
        resolvedCount: 2,
      });
      expect(world.sent).toHaveLength(1);
      const email = world.sent[0];
      expect(email?.subject).toBe(
        "Acme resolved 2 of your feedback on Homepage cut v2",
      );
      expect(email?.body).toContain(world.pageOf("feedback_1"));
      expect(email?.body).toContain(world.pageOf("feedback_2"));
      expect(world.units).toEqual(["org_1"]);
    });

    it("sends nothing to a Reviewer of a Video with no address", async () => {
      const world = videoWorld({ reviewer: { email: null } });

      await expect(world.close()).resolves.toEqual({
        sent: false,
        reason: "reviewer_unreachable",
      });
      expect(world.sent).toEqual([]);
    });

    it("sends nothing once the Share link the Reviewer came through was revoked, and clears the marks", async () => {
      // A new link revokes the old one: the email must not hand it over.
      const world = videoWorld({
        reviewer: { videoShareTokenHash: generateShareLinkSecret().hash },
      });

      await expect(world.close()).resolves.toEqual({
        sent: false,
        reason: "share_link_unavailable",
      });
      expect(world.sent).toEqual([]);
      expect(world.units).toEqual([]);
      expect(world.table[0]?.notificationPending).toBe(false);
    });

    it("sends nothing once the Share link can no longer be rebuilt, clears the marks, and catches nothing up", async () => {
      const world = videoWorld();
      // Encrypted under the auth secret before its rotation.
      vi.stubEnv("BETTER_AUTH_SECRET", "rotated-auth-secret");

      await expect(world.close()).resolves.toEqual({
        sent: false,
        reason: "share_link_unavailable",
      });
      expect(world.sent).toEqual([]);
      expect(world.units).toEqual([]);
      expect(world.table[0]?.notificationPending).toBe(false);

      await expect(world.close()).resolves.toEqual({
        sent: false,
        reason: "nothing_pending",
      });
      expect(world.sent).toEqual([]);
    });
  });

  describe("a resolution", () => {
    const linkOf = (feedbackId: string) =>
      buildFeedbackLinkUrl({
        feedbackId,
        reviewerId: "reviewer_1",
        linkGeneration: "gen_1",
      });

    it("emails the Reviewer that their Feedback was resolved once the window closes", async () => {
      const world = fakeWorld({
        comments: [],
        feedback: { status: "resolved", resolutionNoticePending: true },
      });

      const result = await world.close();

      expect(result).toEqual({ sent: true, replyCount: 0, resolvedCount: 1 });
      expect(world.sent).toHaveLength(1);
      const email = world.sent[0];
      expect(email?.to).toBe("marie@example.com");
      expect(email?.from).toMatch(/^"Acme via Faster Fixes" </);
      expect(email?.subject).toBe(
        "Acme resolved your feedback on Marketing site",
      );
      expect(email).not.toHaveProperty("replyTo");
      expect(email?.body).toContain("The checkout button is hidden on mobile.");
      expect(email?.body).toContain(linkOf("feedback_1"));
      expect(email?.body).toContain("Answers to this email are not read");
      const stopUrl = buildStopLink("reviewer_1").url;
      expect(email?.headers?.["List-Unsubscribe"]).toBe(`<${stopUrl}>`);
      expect(email?.body).toContain(stopUrl);
      expect(email?.body).toMatch(/privacy/i);
      expect(email?.text).toContain("resolved");
      expect(email?.body).not.toContain("ff_token");
      expect(world.feedbackTable[0]?.resolutionNoticePending).toBe(false);
      expect(world.units).toEqual(["org_1"]);
    });

    it("sends nothing with resolution emails off, and nothing once they are turned on", async () => {
      const world = fakeWorld({
        comments: [],
        feedback: { status: "resolved", resolutionNoticePending: true },
        notifyReviewerOnResolved: false,
      });

      await expect(world.close()).resolves.toEqual({
        sent: false,
        reason: "resolutions_off",
      });
      expect(world.feedbackTable[0]?.resolutionNoticePending).toBe(false);

      world.state.notifyReviewerOnResolved = true;
      await expect(world.close()).resolves.toEqual({
        sent: false,
        reason: "nothing_pending",
      });
      expect(world.sent).toEqual([]);
      expect(world.units).toEqual([]);
    });

    it("announces nothing when the Feedback was reopened before the window closed", async () => {
      // Leaving resolved cleared the mark.
      const world = fakeWorld({
        comments: [],
        feedback: { status: "new", resolutionNoticePending: false },
      });

      await expect(world.close()).resolves.toEqual({
        sent: false,
        reason: "nothing_pending",
      });
      expect(world.sent).toEqual([]);
    });

    it("announces nothing when the Feedback is no longer resolved, even with the mark left", async () => {
      const world = fakeWorld({
        comments: [],
        feedback: { status: "in_progress", resolutionNoticePending: true },
      });

      await expect(world.close()).resolves.toEqual({
        sent: false,
        reason: "nothing_pending",
      });
      expect(world.sent).toEqual([]);
      expect(world.feedbackTable[0]?.resolutionNoticePending).toBe(false);
    });

    it("sends a Reply and the resolution of the same Feedback in one email", async () => {
      const world = fakeWorld({
        comments: [reply("comment_1", { body: "Deployed the fix." })],
        feedback: { status: "resolved", resolutionNoticePending: true },
      });

      await expect(world.close()).resolves.toEqual({
        sent: true,
        replyCount: 1,
        resolvedCount: 1,
      });
      expect(world.sent).toHaveLength(1);
      expect(world.sent[0]?.subject).toBe(
        "Acme replied to and resolved your feedback on Marketing site",
      );
      expect(world.sent[0]?.text).toContain("Deployed the fix.");
      expect(world.sent[0]?.text).toContain(
        "Acme marked your feedback as resolved.",
      );
      expect(world.units).toEqual(["org_1"]);
    });

    it("sends the resolution alone when Reply emails are off", async () => {
      const world = fakeWorld({
        comments: [reply("comment_1", { body: "Deployed the fix." })],
        feedback: { status: "resolved", resolutionNoticePending: true },
        notifyReviewerOnReply: false,
      });

      await expect(world.close()).resolves.toEqual({
        sent: true,
        replyCount: 0,
        resolvedCount: 1,
      });
      expect(world.sent[0]?.subject).toBe(
        "Acme resolved your feedback on Marketing site",
      );
      expect(world.sent[0]?.text).not.toContain("Deployed the fix.");
      expect(world.table[0]?.notifiedAt).toBeNull();
    });

    it("sends the Replies alone when resolution emails are off", async () => {
      const world = fakeWorld({
        feedback: { status: "resolved", resolutionNoticePending: true },
        notifyReviewerOnResolved: false,
      });

      await expect(world.close()).resolves.toEqual({
        sent: true,
        replyCount: 1,
        resolvedCount: 0,
      });
      expect(world.sent[0]?.text).not.toContain(
        "marked your feedback as resolved",
      );
    });

    it("lists the Reviewer's Feedback resolved together in one email, each with its own link", async () => {
      const world = fakeWorld({
        comments: [reply("comment_4", { feedbackId: "feedback_4" })],
        feedback: { status: "resolved", resolutionNoticePending: true },
        otherFeedback: [
          resolvedFeedback("feedback_2", {
            createdAt: new Date(NOW.getTime() - 50 * MINUTE),
          }),
          resolvedFeedback("feedback_3", {
            createdAt: new Date(NOW.getTime() - 40 * MINUTE),
          }),
          // Has a pending Reply: keeps its own email.
          resolvedFeedback("feedback_4"),
          // Another Reviewer's.
          resolvedFeedback("feedback_5", { reviewerId: "reviewer_2" }),
          // Resolved before, already announced.
          storedFeedback("feedback_6", { status: "resolved" }),
        ],
      });

      await expect(world.close()).resolves.toEqual({
        sent: true,
        replyCount: 0,
        resolvedCount: 3,
      });
      expect(world.sent).toHaveLength(1);
      const email = world.sent[0];
      expect(email?.subject).toBe(
        "Acme resolved 3 of your feedback on Marketing site",
      );
      for (const id of ["feedback_1", "feedback_2", "feedback_3"]) {
        expect(email?.body).toContain(linkOf(id));
      }
      for (const id of ["feedback_4", "feedback_5", "feedback_6"]) {
        expect(email?.body).not.toContain(linkOf(id));
      }
      expect(email?.text).toContain("Description of feedback_2.");
      expect(world.units).toEqual(["org_1"]);

      // The windows of the Feedback it took close on nothing.
      await expect(world.close("feedback_2")).resolves.toEqual({
        sent: false,
        reason: "nothing_pending",
      });
      await expect(world.close("feedback_3")).resolves.toEqual({
        sent: false,
        reason: "nothing_pending",
      });

      // The Feedback with a Reply in its window keeps its own email.
      await expect(world.close("feedback_4")).resolves.toEqual({
        sent: true,
        replyCount: 1,
        resolvedCount: 1,
      });
      expect(world.sent).toHaveLength(2);
      expect(world.sent[1]?.body).toContain(linkOf("feedback_4"));
      expect(world.units).toEqual(["org_1", "org_1"]);
    });

    it("does not take the other resolutions into an email that carries Replies", async () => {
      const world = fakeWorld({
        feedback: { status: "resolved", resolutionNoticePending: true },
        otherFeedback: [resolvedFeedback("feedback_2")],
      });

      await world.close();

      expect(world.sent[0]?.body).not.toContain(linkOf("feedback_2"));
      expect(world.feedbackTable[1]?.resolutionNoticePending).toBe(true);
    });

    it.each([
      [
        "a deactivated Reviewer",
        { reviewer: { isActive: false } },
        "reviewer_unreachable",
      ],
      [
        "a Reviewer who used the Stop link",
        { stopped: true },
        "reviewer_unreachable",
      ],
      [
        "an imported Feedback",
        { feedback: { origin: "import" } },
        "feedback_imported",
      ],
      [
        "the Email ceiling reached",
        { emailCeilingReached: true },
        "email_ceiling_reached",
      ],
    ] as const)(
      "clears the resolution notice and sends nothing for %s",
      async (_, setup, reason) => {
        const world = fakeWorld({
          comments: [],
          ...setup,
          feedback: {
            status: "resolved",
            resolutionNoticePending: true,
            ...("feedback" in setup ? setup.feedback : {}),
          },
        });

        await expect(world.close()).resolves.toEqual({ sent: false, reason });
        expect(world.sent).toEqual([]);
        expect(world.units).toEqual([]);
        expect(world.feedbackTable[0]?.resolutionNoticePending).toBe(false);
      },
    );

    it("gives every claimed resolution notice back when the mailer fails", async () => {
      const world = fakeWorld({
        comments: [],
        feedback: { status: "resolved", resolutionNoticePending: true },
        otherFeedback: [resolvedFeedback("feedback_2")],
      });
      world.failures.push(new Error("mailer down"));

      await expect(world.close()).rejects.toThrow("mailer down");
      expect(
        world.feedbackTable.map((row) => row.resolutionNoticePending),
      ).toEqual([true, true]);
      expect(world.units).toEqual([]);

      await expect(world.close()).resolves.toEqual({
        sent: true,
        replyCount: 0,
        resolvedCount: 2,
      });
    });
  });
});
