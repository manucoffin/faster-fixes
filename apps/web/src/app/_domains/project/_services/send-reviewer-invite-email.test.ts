import type { MailOptions, Mailer } from "@/lib/mailer/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateReviewerToken } from "../_helpers/reviewer-link";
import {
  buildStopLinkUrl,
  fingerprintReviewerEmail,
} from "../_helpers/stop-link";
import { sendReviewerInviteEmail } from "./send-reviewer-invite-email";

type FakeDb = NonNullable<Parameters<typeof sendReviewerInviteEmail>[1]>;

type FakeReviewer = {
  id: string;
  videoId: string | null;
  isActive: boolean;
  email: string | null;
  stoppedEmailFingerprints: string[];
  tokenEncrypted: string | null;
};

/** One Reviewer, its Project, an inviting Member and a mailer that collects. */
function fakeWorld(overrides: Partial<FakeReviewer> | null = {}) {
  const token = generateReviewerToken();
  const reviewer =
    overrides === null
      ? null
      : {
          id: "reviewer_1",
          videoId: null,
          isActive: true,
          email: "marie@example.com",
          stoppedEmailFingerprints: [],
          tokenEncrypted: token.encrypted,
          ...overrides,
          project: {
            name: "Marketing site",
            domain: "acme.test",
            organization: { name: "Acme" },
          },
        };

  const db = {
    reviewer: { findUnique: vi.fn().mockResolvedValue(reviewer) },
    user: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ name: "Paul Martin", email: "paul@acme.test" }),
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

  return { db, mail, sent, token };
}

describe("sendReviewerInviteEmail", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
    vi.stubEnv("INSTANCE_NAME", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends the Reviewer link on the Project's domain, from the Organization, with the Member as Reply-To", async () => {
    const world = fakeWorld();

    const result = await sendReviewerInviteEmail(
      { reviewerId: "reviewer_1", invitedByUserId: "user_1" },
      world.db,
      world.mail,
    );

    expect(result).toEqual({ sent: true });
    expect(world.sent).toHaveLength(1);
    const email = world.sent[0];
    expect(email?.to).toBe("marie@example.com");
    expect(email?.from).toMatch(/^"Acme via Faster Fixes" </);
    expect(email?.replyTo).toBe("paul@acme.test");
    expect(email?.subject).toBe("Acme invites you to review Marketing site");
    expect(email?.body).toContain(
      `https://acme.test?ff_token=${world.token.raw}`,
    );
    expect(email?.body).toContain("Paul Martin from Acme");
    expect(email?.body).not.toContain("Answers to this email are not read");
  });

  it("carries the Stop link, its headers, the privacy notice and a plain-text part", async () => {
    const world = fakeWorld();

    await sendReviewerInviteEmail(
      { reviewerId: "reviewer_1", invitedByUserId: "user_1" },
      world.db,
      world.mail,
    );

    const email = world.sent[0];
    const stopUrl = buildStopLinkUrl("reviewer_1");
    expect(email?.headers).toEqual({
      "List-Unsubscribe": `<${stopUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
    expect(email?.body).toContain(stopUrl);
    expect(email?.body).toMatch(/privacy/i);
    expect(email?.text).toContain(world.token.raw);
    expect(email?.text).toContain(stopUrl);
    expect(email?.text).not.toContain("<html");
  });

  it("has no Reply-To when an API token sent it, and says answers are not read", async () => {
    const world = fakeWorld();

    await sendReviewerInviteEmail(
      { reviewerId: "reviewer_1" },
      world.db,
      world.mail,
    );

    const email = world.sent[0];
    expect(email).not.toHaveProperty("replyTo");
    expect(email?.body).toContain("Answers to this email are not read");
    expect(email?.text).toContain("Acme invites you");
  });

  it.each([
    ["a deleted Reviewer", null, "no_recipient"],
    ["a removed address", { email: null }, "no_recipient"],
    ["a deactivated Reviewer", { isActive: false }, "reviewer_unreachable"],
    [
      "a link that no longer rebuilds",
      { tokenEncrypted: "garbage" },
      "link_unavailable",
    ],
  ] as const)(
    "sends nothing to %s since the request",
    async (_, reviewer, reason) => {
      const world = fakeWorld(reviewer);

      const result = await sendReviewerInviteEmail(
        { reviewerId: "reviewer_1", invitedByUserId: "user_1" },
        world.db,
        world.mail,
      );

      expect(result).toEqual({ sent: false, reason });
      expect(world.sent).toEqual([]);
    },
  );

  it("sends nothing to an address that used the Stop link since the request", async () => {
    const world = fakeWorld({
      stoppedEmailFingerprints: [fingerprintReviewerEmail("marie@example.com")],
    });

    const result = await sendReviewerInviteEmail(
      { reviewerId: "reviewer_1" },
      world.db,
      world.mail,
    );

    expect(result).toEqual({ sent: false, reason: "reviewer_unreachable" });
    expect(world.sent).toEqual([]);
  });
});
