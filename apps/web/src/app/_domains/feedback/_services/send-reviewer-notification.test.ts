import {
  buildStopLink,
  fingerprintReviewerEmail,
} from "@/app/_domains/project";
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
};

type FakeReviewer = {
  id: string;
  isActive: boolean;
  email: string | null;
  stoppedEmailFingerprints: string[];
  linkGeneration: string;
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
    ...overrides,
  };
}

/**
 * One Feedback with its Reviewer, Project and Comments, a mailer that
 * collects and the Email ceiling, with every unit it counts.
 */
function fakeWorld({
  comments = [reply("comment_1")],
  reviewer: reviewerOverrides = {},
  feedback: feedbackOverrides = {},
  notifyReviewerOnReply = true,
  emailCeilingReached = false,
  feedbackGone = false,
  stopped = false,
}: {
  comments?: StoredComment[];
  reviewer?: Partial<FakeReviewer>;
  feedback?: { origin?: string; videoId?: string | null; description?: string };
  notifyReviewerOnReply?: boolean;
  emailCeilingReached?: boolean;
  feedbackGone?: boolean;
  /** Whether the Reviewer's address used the Stop link. */
  stopped?: boolean;
} = {}) {
  const table = [...comments];
  const reviewer: FakeReviewer = {
    id: "reviewer_1",
    isActive: true,
    email: "marie@example.com",
    stoppedEmailFingerprints: stopped
      ? [fingerprintReviewerEmail("marie@example.com")]
      : [],
    linkGeneration: "gen_1",
    ...reviewerOverrides,
  };
  const state = { notifyReviewerOnReply, emailCeilingReached };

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
      findUnique: vi.fn(async () =>
        feedbackGone
          ? null
          : {
              id: "feedback_1",
              origin: "widget",
              videoId: null,
              description: "The checkout button is hidden on mobile.",
              recordingDurationMs: null,
              transcript: null,
              ...feedbackOverrides,
              reviewer,
              project: {
                name: "Marketing site",
                notifyReviewerOnReply: state.notifyReviewerOnReply,
                organizationId: "org_1",
                organization: { name: "Acme" },
              },
            },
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

  const deps: SendReviewerNotificationDeps = {
    db,
    mail,
    now: () => NOW,
    readEmailCeiling: async () => ({ allowed: !state.emailCeilingReached }),
    recordUnit: async (organizationId) => {
      units.push(organizationId);
    },
  };

  return {
    table,
    reviewer,
    state,
    sent,
    failures,
    units,
    close: () => sendReviewerNotification({ feedbackId: "feedback_1" }, deps),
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

    expect(result).toEqual({ sent: true, replyCount: 1 });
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

    expect(result).toEqual({ sent: true, replyCount: 2 });
    expect(world.sent).toHaveLength(1);
    const text = world.sent[0]?.text ?? "";
    expect(text.indexOf("First answer.")).toBeLessThan(
      text.indexOf("Second answer."),
    );
    expect(world.units).toEqual(["org_1"]);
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
        "a Feedback about a Video",
        { feedback: { videoId: "video_1" } },
        "feedback_about_video",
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
});
