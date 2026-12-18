import { withEmailConfirmation } from "@/app/_domains/project";
import { generateShareLinkSecret } from "@/app/_domains/video";
import type { MailOptions, Mailer } from "@/lib/mailer/types";
import { APP_URL } from "@/app/_constants/app";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildFeedbackLinkUrl } from "../_helpers/feedback-link";
import { sendReviewerEmailConfirmation } from "./send-reviewer-email-confirmation";

type FakeDb = NonNullable<Parameters<typeof sendReviewerEmailConfirmation>[1]>;

type FakeFeedback = {
  videoId: string | null;
  origin: string;
};

type FakeReviewer = {
  id: string;
  isActive: boolean;
  pendingEmail: string | null;
};

const LINK_GENERATION = "generation_1";

/**
 * One Feedback, its Reviewer and Project, and a mailer that collects. The
 * database knows the Feedback only: reading or charging the Email ceiling
 * would throw.
 */
type FakeHolder = {
  id: string;
  videoId: string | null;
  email: string;
  isActive: boolean;
};

function fakeWorld({
  feedback = {},
  reviewer = {},
  otherReviewers = [],
}: {
  feedback?: Partial<FakeFeedback> | null;
  reviewer?: Partial<FakeReviewer>;
  /** The other Reviewers of the Project, active or not. */
  otherReviewers?: FakeHolder[];
} = {}) {
  const row =
    feedback === null
      ? null
      : {
          id: "feedback_1",
          projectId: "project_1",
          videoId: null,
          origin: "widget",
          ...feedback,
          reviewer: {
            id: "reviewer_1",
            isActive: true,
            linkGeneration: LINK_GENERATION,
            pendingEmail: "marie@example.com",
            ...reviewer,
          },
          project: {
            name: "Marketing site",
            domain: "acme.test",
            organization: { name: "Acme" },
          },
        };

  const db = {
    feedback: { findUnique: vi.fn().mockResolvedValue(row) },
    reviewer: {
      findFirst: vi.fn(
        async ({
          where,
        }: {
          where: {
            projectId: string;
            videoId: null;
            email: string;
            id: { not: string };
          };
        }) =>
          otherReviewers.find(
            (other) =>
              where.projectId === "project_1" &&
              other.videoId === where.videoId &&
              other.email === where.email &&
              other.id !== where.id.not,
          ) ?? null,
      ),
    },
  } as unknown as FakeDb;

  const sent: MailOptions[] = [];
  const mail: Mailer = {
    emails: {
      send: async (options) => {
        sent.push(options);
        return { success: true, message: "sent" };
      },
    },
  };

  return { db, mail, sent };
}

function send(world: ReturnType<typeof fakeWorld>) {
  return sendReviewerEmailConfirmation(
    { reviewerId: "reviewer_1", feedbackId: "feedback_1" },
    world.db,
    world.mail,
  );
}

describe("sendReviewerEmailConfirmation", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
    vi.stubEnv("INSTANCE_NAME", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends the address awaiting confirmation one email from the Organization", async () => {
    const world = fakeWorld();

    const result = await send(world);

    expect(result).toEqual({ sent: true });
    expect(world.sent).toHaveLength(1);
    const email = world.sent[0];
    expect(email?.to).toBe("marie@example.com");
    expect(email?.from).toMatch(/^"Acme via Faster Fixes" </);
    expect(email?.subject).toBe(
      "Confirm your email address for replies from Acme",
    );
    expect(email).not.toHaveProperty("replyTo");
  });

  it("signs with the instance's name on a self-hosted instance", async () => {
    vi.stubEnv("INSTANCE_NAME", "Studio Reviews");
    const world = fakeWorld();

    await send(world);

    expect(world.sent[0]?.from).toMatch(/^"Acme via Studio Reviews" </);
  });

  it("links to the Feedback page it was asked from, carrying the confirmation secret", async () => {
    const world = fakeWorld();

    await send(world);

    const link = withEmailConfirmation(
      buildFeedbackLinkUrl({
        feedbackId: "feedback_1",
        reviewerId: "reviewer_1",
        linkGeneration: LINK_GENERATION,
      }),
      { reviewerId: "reviewer_1", pendingEmail: "marie@example.com" },
    );
    expect(link).toMatch(/\/feedback\/feedback_1\/[^/?]+\?confirm=[\w-]+$/);
    const email = world.sent[0];
    expect(email?.body).toContain(link);
    expect(email?.text).toContain(link);
  });

  it("says who asks and about which website, in HTML and in plain text, with the fixed sentences and the privacy notice", async () => {
    const world = fakeWorld();

    await send(world);

    const email = world.sent[0];
    for (const part of [email?.body, email?.text]) {
      expect(part).toContain("Acme");
      expect(part).toContain("Marketing site");
      expect(part).toContain("acme.test");
      expect(part).toContain("Confirm email address");
      expect(part).toContain(
        "The link works for 7 days. Answers to this email are not read.",
      );
      expect(part).toContain(
        "If this was not you, ignore this email. The address is erased after 7 days and no other email is sent.",
      );
      expect(part).toMatch(/privacy/i);
    }
    expect(email?.text).not.toContain("<html");
  });

  it("carries no Stop link and no List-Unsubscribe header", async () => {
    const world = fakeWorld();

    await send(world);

    const email = world.sent[0];
    expect(email).not.toHaveProperty("headers");
    expect(email?.body).not.toContain("/stop/");
    expect(email?.body).not.toMatch(/stop these emails/i);
  });

  it.each([
    ["no address awaiting any more", { reviewer: { pendingEmail: null } }],
    ["a deactivated Reviewer", { reviewer: { isActive: false } }],
    ["a deleted Feedback", { feedback: null }],
    ["a Feedback of another Reviewer", { reviewer: { id: "reviewer_2" } }],
  ] as const)("sends nothing for %s", async (_, overrides) => {
    const world = fakeWorld(overrides);

    const result = await send(world);

    expect(result.sent).toBe(false);
    expect(world.sent).toEqual([]);
  });

  it.each([
    ["an active", true],
    ["a deactivated", false],
  ])(
    "sends nothing for an address %s Widget Reviewer of the Project holds",
    async (_, isActive) => {
      const world = fakeWorld({
        otherReviewers: [
          {
            id: "reviewer_2",
            videoId: null,
            email: "marie@example.com",
            isActive,
          },
        ],
      });

      const result = await send(world);

      expect(result).toEqual({ sent: false, reason: "address_taken" });
      expect(world.sent).toEqual([]);
    },
  );

  it("still sends when only a Reviewer of a Video holds the address", async () => {
    const world = fakeWorld({
      otherReviewers: [
        {
          id: "reviewer_2",
          videoId: "video_1",
          email: "marie@example.com",
          isActive: true,
        },
      ],
    });

    const result = await send(world);

    expect(result).toEqual({ sent: true });
    expect(world.sent).toHaveLength(1);
  });
});

/**
 * A Reviewer of a Video asking from the Share link page: the event carries no
 * Feedback, and the database knows the Reviewer and their Video only.
 */
function fakeVideoWorld({
  reviewer = {},
  video,
}: {
  reviewer?: Partial<FakeReviewer> & { videoShareTokenHash?: string | null };
  video?: {
    title: string;
    shareTokenEncrypted: string;
    shareTokenHash: string;
  } | null;
} = {}) {
  const row = {
    id: "reviewer_1",
    isActive: true,
    pendingEmail: "marie@example.com",
    // On the Video's current Share link unless a test says otherwise.
    videoShareTokenHash: video?.shareTokenHash ?? null,
    ...reviewer,
    video: video === undefined ? null : video,
    project: { organization: { name: "Acme" } },
  };
  const db = {
    reviewer: {
      findUnique: vi.fn().mockResolvedValue(row),
      // Reading who else holds the address would throw: no check for a Video.
    },
  } as unknown as FakeDb;

  const sent: MailOptions[] = [];
  const mail: Mailer = {
    emails: {
      send: async (options) => {
        sent.push(options);
        return { success: true, message: "sent" };
      },
    },
  };
  return { db, mail, sent };
}

describe("sendReviewerEmailConfirmation for a Reviewer of a Video", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
    vi.stubEnv("INSTANCE_NAME", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function sendForVideo(world: ReturnType<typeof fakeVideoWorld>) {
    return sendReviewerEmailConfirmation(
      { reviewerId: "reviewer_1", feedbackId: null },
      world.db,
      world.mail,
    );
  }

  it("links to the Share link page with the Reviewer designated and the confirmation secret", async () => {
    const { secret, encrypted, hash } = generateShareLinkSecret();
    const world = fakeVideoWorld({
      video: {
        title: "Spring campaign, cut 2",
        shareTokenEncrypted: encrypted,
        shareTokenHash: hash,
      },
    });

    const result = await sendForVideo(world);

    expect(result).toEqual({ sent: true });
    const email = world.sent[0];
    expect(email?.to).toBe("marie@example.com");
    expect(email?.from).toMatch(/^"Acme via Faster Fixes" </);
    expect(email?.subject).toBe(
      "Confirm your email address for replies from Acme",
    );
    const link = withEmailConfirmation(
      `${APP_URL}/review/${secret}?reviewer=reviewer_1`,
      { reviewerId: "reviewer_1", pendingEmail: "marie@example.com" },
    );
    expect(email?.body).toContain(link.replaceAll("&", "&amp;"));
    expect(email?.text).toContain(link);
  });

  it("says which Video the request is about, with no Stop link", async () => {
    const { encrypted, hash } = generateShareLinkSecret();
    const world = fakeVideoWorld({
      video: {
        title: "Spring campaign, cut 2",
        shareTokenEncrypted: encrypted,
        shareTokenHash: hash,
      },
    });

    await sendForVideo(world);

    const email = world.sent[0];
    for (const part of [email?.body, email?.text]) {
      expect(part).toContain("Spring campaign, cut 2");
      expect(part).toContain("Confirm email address");
      expect(part).toMatch(/privacy/i);
    }
    expect(email).not.toHaveProperty("headers");
    expect(email?.body).not.toContain("/stop/");
  });

  it("sends nothing once the Share link can no longer be rebuilt", async () => {
    const { encrypted, hash } = generateShareLinkSecret();
    vi.stubEnv("BETTER_AUTH_SECRET", "rotated-auth-secret");
    const world = fakeVideoWorld({
      video: {
        title: "Spring campaign, cut 2",
        shareTokenEncrypted: encrypted,
        shareTokenHash: hash,
      },
    });

    const result = await sendForVideo(world);

    expect(result).toEqual({ sent: false, reason: "share_link_unavailable" });
    expect(world.sent).toEqual([]);
  });

  it("sends nothing once the Share link the Reviewer came through was revoked", async () => {
    const revoked = generateShareLinkSecret();
    const current = generateShareLinkSecret();
    const world = fakeVideoWorld({
      reviewer: { videoShareTokenHash: revoked.hash },
      video: {
        title: "Spring campaign, cut 2",
        shareTokenEncrypted: current.encrypted,
        shareTokenHash: current.hash,
      },
    });

    const result = await sendForVideo(world);

    expect(result).toEqual({ sent: false, reason: "share_link_unavailable" });
    expect(world.sent).toEqual([]);
  });

  it.each([
    ["no address awaiting any more", { pendingEmail: null }],
    ["a deactivated Reviewer", { isActive: false }],
  ])("sends nothing for %s", async (_, reviewer) => {
    const { encrypted, hash } = generateShareLinkSecret();
    const world = fakeVideoWorld({
      reviewer,
      video: {
        title: "Spring campaign, cut 2",
        shareTokenEncrypted: encrypted,
        shareTokenHash: hash,
      },
    });

    const result = await sendForVideo(world);

    expect(result.sent).toBe(false);
    expect(world.sent).toEqual([]);
  });

  it("sends nothing for a Widget Reviewer, who has no Share link page", async () => {
    const world = fakeVideoWorld({ video: null });

    const result = await sendForVideo(world);

    expect(result).toEqual({ sent: false, reason: "no_feedback_page" });
  });
});
