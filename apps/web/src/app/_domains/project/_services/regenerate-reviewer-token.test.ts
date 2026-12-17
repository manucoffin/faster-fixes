import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import crypto from "crypto";
import {
  buildReviewerLink,
  generateReviewerToken,
} from "@/app/_domains/project/_helpers/reviewer-link";
import { fingerprintReviewerEmail } from "@/app/_domains/project/_helpers/stop-link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { regenerateReviewerToken } from "./regenerate-reviewer-token";
import { ReviewerHasNoLinkError } from "../_helpers/reviewer-has-no-link-error";
import {
  ReviewerEmailsStoppedError,
  ReviewerHasNoEmailError,
  ReviewerInactiveError,
} from "../_helpers/reviewer-invite-errors";

type FakeDb = NonNullable<Parameters<typeof regenerateReviewerToken>[1]>;
type InviteDeps = NonNullable<Parameters<typeof regenerateReviewerToken>[2]>;

type FakeReviewer = {
  projectId: string;
  createdVia: string;
  isActive: boolean;
  email: string | null;
  stoppedEmailFingerprints: string[];
  token: string;
  tokenEncrypted: string | null;
  linkGeneration: string;
  invitedAt: Date | null;
  invitedLinkGeneration: string | null;
};

const NOW = new Date("2026-12-15T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;

const user = { actor: { kind: "user" as const, userId: "user_1" } };
const apiToken = {
  actor: { kind: "api" as const, apiTokenId: "token_1" },
  projectIds: ["project_1"],
};
const input = { reviewerId: "reviewer_1", ...user };

/**
 * One Reviewer kept in memory, so the Invite email asked with "New link"
 * reads the link this write just stored, with the ceilings and the emails
 * handed to the background function collected.
 */
function fakeWorld({
  reviewer: overrides = {},
  membership = { id: "member_1" },
  emailCeilingReached = false,
  inviteCeilingReached = false,
}: {
  reviewer?: Partial<FakeReviewer> | null;
  membership?: { id: string } | null;
  emailCeilingReached?: boolean;
  inviteCeilingReached?: boolean;
} = {}) {
  const reviewer: FakeReviewer | null =
    overrides === null
      ? null
      : {
          projectId: "project_1",
          createdVia: "member",
          isActive: true,
          email: "marie@example.com",
          stoppedEmailFingerprints: [],
          token: "hash_0",
          tokenEncrypted: generateReviewerToken().encrypted,
          linkGeneration: "gen_1",
          invitedAt: null,
          invitedLinkGeneration: null,
          ...overrides,
        };

  const units: string[] = [];
  const events: { reviewerId: string; invitedByUserId?: string }[] = [];

  const db = {
    project: {
      findUnique: vi.fn().mockResolvedValue({
        id: "project_1",
        organizationId: "org_1",
        domain: "example.com",
      }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    reviewer: {
      findUnique: vi.fn(async () => (reviewer ? { ...reviewer } : null)),
      update: vi.fn(async ({ data }: { data: Partial<FakeReviewer> }) => {
        Object.assign(reviewer!, data);
        return { id: "reviewer_1" };
      }),
      updateMany: vi.fn(
        async ({
          data,
        }: {
          data: { invitedAt: Date; invitedLinkGeneration: string };
        }) => {
          const free =
            reviewer!.invitedAt === null ||
            reviewer!.invitedAt.getTime() <= NOW.getTime() - 24 * HOUR ||
            reviewer!.invitedLinkGeneration !== reviewer!.linkGeneration;
          if (!free) return { count: 0 };
          Object.assign(reviewer!, data);
          return { count: 1 };
        },
      ),
    },
  } as unknown as FakeDb;

  const inviteDeps: InviteDeps = {
    now: () => NOW,
    readEmailCeiling: async () => ({
      allowed: !emailCeilingReached,
      resetsAt: new Date("2027-01-01T00:00:00.000Z"),
    }),
    chargeInviteCeiling: async () => ({
      allowed: !inviteCeilingReached,
      limit: 20,
      remaining: inviteCeilingReached ? 0 : 19,
      resetAt: NOW.getTime() + 5 * HOUR,
      retryAfterSeconds: 0,
    }),
    recordUnit: async (organizationId) => {
      units.push(organizationId);
    },
    announceCeilingReached: async () => {},
    sendEvent: async (data) => {
      events.push(data);
    },
  };

  return { db, inviteDeps, reviewer, units, events };
}

describe("regenerateReviewerToken", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reports an unknown reviewer as not found", async () => {
    const { db } = fakeWorld({ reviewer: null });

    await expect(regenerateReviewerToken(input, db)).rejects.toThrow(
      new NotFoundError("Reviewer not found."),
    );
  });

  it.each(["video", "import"])(
    "refuses a `%s` Reviewer, who has no Reviewer link, and replaces nothing",
    async (createdVia) => {
      const { db } = fakeWorld({ reviewer: { createdVia } });

      await expect(regenerateReviewerToken(input, db)).rejects.toThrow(
        ReviewerHasNoLinkError,
      );
      expect(db.reviewer.update).not.toHaveBeenCalled();
    },
  );

  it("refuses a caller who is not an owner or an admin of the reviewer's organization", async () => {
    const { db } = fakeWorld({ membership: null });

    await expect(regenerateReviewerToken(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(db.member.findFirst).toHaveBeenCalledWith({
      where: {
        organizationId: "org_1",
        userId: "user_1",
        role: { in: ["owner", "admin"] },
      },
    });
    expect(db.reviewer.update).not.toHaveBeenCalled();
  });

  it("refuses an API token that does not cover the Project", async () => {
    const { db } = fakeWorld();

    await expect(
      regenerateReviewerToken(
        { reviewerId: "reviewer_1", ...apiToken, projectIds: ["project_2"] },
        db,
      ),
    ).rejects.toThrow(new NotFoundError("Project not found."));
    expect(db.reviewer.update).not.toHaveBeenCalled();
  });

  it("stores only the hash of the token carried by the link it returns", async () => {
    const { db } = fakeWorld();

    const result = await regenerateReviewerToken(input, db);

    const prefix = "https://example.com?ff_token=";
    expect(result.shareUrl.startsWith(prefix)).toBe(true);
    const token = result.shareUrl.slice(prefix.length);
    expect(db.reviewer.update).toHaveBeenCalledWith({
      where: { id: "reviewer_1" },
      data: expect.objectContaining({
        token: crypto.createHash("sha256").update(token).digest("hex"),
      }),
    });
  });

  it("stores the new token encrypted, so the link it returns is the one rebuilt later", async () => {
    const { db, reviewer } = fakeWorld();

    const result = await regenerateReviewerToken(input, db);

    expect(
      buildReviewerLink({
        domain: "example.com",
        tokenEncrypted: reviewer!.tokenEncrypted,
      }),
    ).toBe(result.shareUrl);
  });

  it("replaces the link generation value in the same write, killing every Feedback link", async () => {
    const { db, reviewer } = fakeWorld();

    await regenerateReviewerToken(input, db);

    expect(db.reviewer.update).toHaveBeenCalledTimes(1);
    expect(reviewer!.linkGeneration).toEqual(expect.any(String));
    expect(reviewer!.linkGeneration).not.toBe("gen_1");
  });

  it("gives a Reviewer from an Open origin a link that can be copied and sent, and keeps their source", async () => {
    const { db, inviteDeps, reviewer, events } = fakeWorld({
      reviewer: { createdVia: "open_origin", tokenEncrypted: null },
    });

    const result = await regenerateReviewerToken(
      { ...input, sendInvite: true },
      db,
      inviteDeps,
    );

    expect(
      buildReviewerLink({
        domain: "example.com",
        tokenEncrypted: reviewer!.tokenEncrypted,
      }),
    ).toBe(result.shareUrl);
    expect(result.invite).toEqual({ sent: true, invitedAt: NOW });
    expect(events).toHaveLength(1);
    expect(reviewer!.createdVia).toBe("open_origin");
  });

  describe('with "Send the link by email"', () => {
    it("sends nothing when the box is unchecked", async () => {
      const { db, inviteDeps, reviewer, events, units } = fakeWorld();

      const result = await regenerateReviewerToken(input, db, inviteDeps);

      expect(result.invite).toBeNull();
      expect(events).toEqual([]);
      expect(units).toEqual([]);
      expect(reviewer!.invitedAt).toBeNull();
    });

    it("sends the new link, counted by the Email ceiling, with the Member as sender", async () => {
      const { db, inviteDeps, reviewer, events, units } = fakeWorld();

      const result = await regenerateReviewerToken(
        { ...input, sendInvite: true },
        db,
        inviteDeps,
      );

      expect(result.invite).toEqual({ sent: true, invitedAt: NOW });
      expect(events).toEqual([
        { reviewerId: "reviewer_1", invitedByUserId: "user_1" },
      ]);
      expect(units).toEqual(["org_1"]);
      expect(reviewer!.invitedLinkGeneration).toBe(reviewer!.linkGeneration);
    });

    it("sends the new link even less than 24 hours after the previous Invite email", async () => {
      const { db, inviteDeps, events } = fakeWorld({
        reviewer: {
          invitedAt: new Date(NOW.getTime() - HOUR),
          invitedLinkGeneration: "gen_1",
        },
      });

      const result = await regenerateReviewerToken(
        { ...input, sendInvite: true },
        db,
        inviteDeps,
      );

      expect(result.invite).toMatchObject({ sent: true });
      expect(events).toHaveLength(1);
    });

    it("replaces the link and says why when the Email ceiling is reached, leaving the invite date alone", async () => {
      const invitedAt = new Date(NOW.getTime() - 48 * HOUR);
      const { db, inviteDeps, reviewer, events, units } = fakeWorld({
        reviewer: { invitedAt, invitedLinkGeneration: "gen_1" },
        emailCeilingReached: true,
      });

      const result = await regenerateReviewerToken(
        { ...input, sendInvite: true },
        db,
        inviteDeps,
      );

      expect(result.shareUrl).toEqual(expect.any(String));
      expect(reviewer!.linkGeneration).not.toBe("gen_1");
      expect(result.invite).toEqual({
        sent: false,
        reason: "email_ceiling_reached",
        resetsAt: new Date("2027-01-01T00:00:00.000Z"),
      });
      expect(events).toEqual([]);
      expect(units).toEqual([]);
      expect(reviewer!.invitedAt).toBe(invitedAt);
    });

    it("replaces the link and says the email was not sent when the Invite email ceiling is reached", async () => {
      const { db, inviteDeps, reviewer, events } = fakeWorld({
        inviteCeilingReached: true,
      });

      const result = await regenerateReviewerToken(
        { ...input, sendInvite: true },
        db,
        inviteDeps,
      );

      expect(reviewer!.linkGeneration).not.toBe("gen_1");
      expect(result.invite).toMatchObject({
        sent: false,
        reason: "invite_email_ceiling_reached",
        message: expect.stringContaining("daily limit of invite emails"),
      });
      expect(events).toEqual([]);
    });

    it.each([
      ["deactivated", () => ({ isActive: false }), ReviewerInactiveError],
      ["without an address", () => ({ email: null }), ReviewerHasNoEmailError],
      [
        "whose address used the Stop link",
        // Read once the secret is stubbed, which a table row is not.
        () => ({
          stoppedEmailFingerprints: [
            fingerprintReviewerEmail("marie@example.com"),
          ],
        }),
        ReviewerEmailsStoppedError,
      ],
    ] as const)(
      "refuses a Reviewer %s before replacing anything, so the previous link keeps working",
      async (_, overrides, refusal) => {
        const { db, inviteDeps, reviewer, events } = fakeWorld({
          reviewer: overrides(),
        });

        await expect(
          regenerateReviewerToken(
            { ...input, sendInvite: true },
            db,
            inviteDeps,
          ),
        ).rejects.toThrow(refusal);
        expect(db.reviewer.update).not.toHaveBeenCalled();
        expect(reviewer!.token).toBe("hash_0");
        expect(reviewer!.linkGeneration).toBe("gen_1");
        expect(events).toEqual([]);
      },
    );

    it("replaces the link of a deactivated Reviewer when nothing is to be sent", async () => {
      const { db, reviewer } = fakeWorld({ reviewer: { isActive: false } });

      await regenerateReviewerToken(input, db);

      expect(reviewer!.linkGeneration).not.toBe("gen_1");
    });

    it("names no sender when an API token asks for it", async () => {
      const { db, inviteDeps, events } = fakeWorld();

      await regenerateReviewerToken(
        { reviewerId: "reviewer_1", sendInvite: true, ...apiToken },
        db,
        inviteDeps,
      );

      expect(events).toEqual([
        { reviewerId: "reviewer_1", invitedByUserId: undefined },
      ]);
    });
  });
});
