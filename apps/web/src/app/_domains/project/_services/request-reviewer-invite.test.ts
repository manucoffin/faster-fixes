import { generateReviewerToken } from "@/app/_domains/project/_helpers/reviewer-link";
import { fingerprintReviewerEmail } from "@/app/_domains/project/_helpers/stop-link";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  requestReviewerInvite,
  type RequestReviewerInviteDeps,
} from "./request-reviewer-invite";
import {
  InviteEmailCeilingReachedError,
  InviteRecentlySentError,
  ReviewerEmailsStoppedError,
  ReviewerHasNoEmailError,
  ReviewerInactiveError,
} from "../_helpers/reviewer-invite-errors";
import { ReviewerHasNoLinkError } from "../_helpers/reviewer-has-no-link-error";
import { ReviewerLinkUnavailableError } from "../_helpers/reviewer-link-unavailable-error";

type FakeDb = NonNullable<RequestReviewerInviteDeps["db"]>;

type FakeReviewer = {
  projectId: string;
  createdVia: string;
  isActive: boolean;
  email: string | null;
  stoppedEmailFingerprints: string[];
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

/**
 * One Reviewer, its Project and the ceilings, with every effect the request
 * can have collected: the stored invite, the units counted and the emails
 * handed to the background function.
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
          tokenEncrypted: generateReviewerToken().encrypted,
          linkGeneration: "gen_1",
          invitedAt: null,
          invitedLinkGeneration: null,
          ...overrides,
        };

  const units: string[] = [];
  const announcements: string[] = [];
  const inviteCharges: string[] = [];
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
      // Applies the claim's condition, or the release's, as the database would.
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { invitedAt?: unknown; invitedLinkGeneration?: unknown };
          data: {
            invitedAt: Date | null;
            invitedLinkGeneration: string | null;
          };
        }) => {
          if (!reviewer) return { count: 0 };
          if (where.invitedAt instanceof Date) {
            const held =
              reviewer.invitedAt?.getTime() === where.invitedAt.getTime() &&
              reviewer.invitedLinkGeneration === where.invitedLinkGeneration;
            if (!held) return { count: 0 };
            Object.assign(reviewer, data);
            return { count: 1 };
          }
          const cutoff = NOW.getTime() - 24 * HOUR;
          const free =
            reviewer.invitedAt === null ||
            reviewer.invitedAt.getTime() <= cutoff ||
            reviewer.invitedLinkGeneration !== reviewer.linkGeneration;
          if (!free) return { count: 0 };
          Object.assign(reviewer, data);
          return { count: 1 };
        },
      ),
    },
  } as unknown as FakeDb;

  const deps: RequestReviewerInviteDeps = {
    db,
    now: () => NOW,
    readEmailCeiling: async () => ({
      allowed: !emailCeilingReached,
      resetsAt: new Date("2027-01-01T00:00:00.000Z"),
    }),
    chargeInviteCeiling: async (organizationId) => {
      if (inviteCeilingReached) {
        return {
          allowed: false,
          limit: 20,
          remaining: 0,
          resetAt: NOW.getTime() + 5 * HOUR,
          retryAfterSeconds: 5 * 3600,
        };
      }
      inviteCharges.push(organizationId);
      return {
        allowed: true,
        limit: 20,
        remaining: 19,
        resetAt: NOW.getTime() + 24 * HOUR,
        retryAfterSeconds: 0,
      };
    },
    recordUnit: async (organizationId) => {
      units.push(organizationId);
    },
    announceCeilingReached: async (organizationId) => {
      announcements.push(organizationId);
    },
    sendEvent: async (data) => {
      events.push(data);
    },
  };

  return { reviewer, db, deps, units, inviteCharges, events, announcements };
}

const input = { reviewerId: "reviewer_1", ...user };

describe("requestReviewerInvite", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("records the invite, counts both ceilings and hands the email on", async () => {
    const world = fakeWorld();

    const result = await requestReviewerInvite(input, world.deps);

    expect(result).toEqual({ sent: true, invitedAt: NOW });
    expect(world.reviewer?.invitedAt).toEqual(NOW);
    expect(world.units).toEqual(["org_1"]);
    expect(world.inviteCharges).toEqual(["org_1"]);
    expect(world.events).toEqual([
      { reviewerId: "reviewer_1", invitedByUserId: "user_1" },
    ]);
  });

  it("names no sender when an API token sends it, so the email has no Reply-To", async () => {
    const world = fakeWorld();

    await requestReviewerInvite(
      { reviewerId: "reviewer_1", ...apiToken },
      world.deps,
    );

    expect(world.events).toEqual([
      { reviewerId: "reviewer_1", invitedByUserId: undefined },
    ]);
  });

  it.each(["video", "import"])(
    "refuses a `%s` Reviewer, who has no Reviewer link, and sends nothing",
    async (createdVia) => {
      const world = fakeWorld({ reviewer: { createdVia } });

      await expect(requestReviewerInvite(input, world.deps)).rejects.toThrow(
        ReviewerHasNoLinkError,
      );
      expect(world.events).toEqual([]);
    },
  );

  it("answers not found before saying a Reviewer outside the token's Projects has no link", async () => {
    const world = fakeWorld({ reviewer: { createdVia: "video" } });

    await expect(
      requestReviewerInvite(
        {
          reviewerId: "reviewer_1",
          actor: { kind: "api", apiTokenId: "token_1" },
          projectIds: ["project_2"],
        },
        world.deps,
      ),
    ).rejects.toThrow(NotFoundError);
  });

  it("refuses a caller who is not an owner or an admin", async () => {
    const world = fakeWorld({ membership: null });

    await expect(requestReviewerInvite(input, world.deps)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(world.events).toEqual([]);
  });

  it("refuses an API token that does not cover the Project", async () => {
    const world = fakeWorld();

    await expect(
      requestReviewerInvite(
        { reviewerId: "reviewer_1", ...apiToken, projectIds: ["other"] },
        world.deps,
      ),
    ).rejects.toThrow(NotFoundError);
  });

  // Each state is built inside its test: the fingerprint needs the stubbed secret.
  it.each([
    [
      "a deactivated Reviewer",
      () => ({ isActive: false, email: null }),
      ReviewerInactiveError,
      "reviewer_inactive",
    ],
    [
      "a Reviewer without an address",
      () => ({ email: null, tokenEncrypted: null }),
      ReviewerHasNoEmailError,
      "reviewer_has_no_email",
    ],
    [
      "an address that used the Stop link",
      () => ({
        stoppedEmailFingerprints: [
          fingerprintReviewerEmail("marie@example.com"),
        ],
        tokenEncrypted: null,
      }),
      ReviewerEmailsStoppedError,
      "reviewer_emails_stopped",
    ],
    [
      "a link that cannot be rebuilt",
      () => ({
        tokenEncrypted: null,
        invitedAt: new Date(NOW.getTime() - HOUR),
      }),
      ReviewerLinkUnavailableError,
      "reviewer_link_unavailable",
    ],
  ])(
    "refuses %s with its own code, before any later check",
    async (_, buildReviewer, ErrorClass, reason) => {
      const reviewer: Partial<FakeReviewer> = buildReviewer();
      const world = fakeWorld({ reviewer, inviteCeilingReached: true });

      const error = await requestReviewerInvite(input, world.deps).catch(
        (caught: unknown) => caught,
      );

      expect(error).toBeInstanceOf(ErrorClass);
      expect(error).toHaveProperty("reason", reason);
      expect(world.reviewer?.invitedAt).toEqual(reviewer.invitedAt ?? null);
      expect(world.units).toEqual([]);
      expect(world.events).toEqual([]);
    },
  );

  it("refuses to send the same link again within 24 hours, and says when it can", async () => {
    const invitedAt = new Date(NOW.getTime() - 3 * HOUR);
    const world = fakeWorld({
      reviewer: { invitedAt, invitedLinkGeneration: "gen_1" },
      inviteCeilingReached: true,
    });

    const error = await requestReviewerInvite(input, world.deps).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(InviteRecentlySentError);
    expect(error).toHaveProperty("reason", "invite_recently_sent");
    expect(error).toHaveProperty(
      "retryAt",
      new Date(invitedAt.getTime() + 24 * HOUR),
    );
    expect((error as Error).message).toContain("Dec 16");
    expect(world.events).toEqual([]);
    expect(world.units).toEqual([]);
  });

  it("sends the same link again once 24 hours have passed", async () => {
    const world = fakeWorld({
      reviewer: {
        invitedAt: new Date(NOW.getTime() - 25 * HOUR),
        invitedLinkGeneration: "gen_1",
      },
    });

    const result = await requestReviewerInvite(input, world.deps);

    expect(result.sent).toBe(true);
    expect(world.reviewer?.invitedAt).toEqual(NOW);
    expect(world.events).toHaveLength(1);
  });

  it("sends a new link even within 24 hours of the previous one's invite", async () => {
    const world = fakeWorld({
      reviewer: {
        invitedAt: new Date(NOW.getTime() - HOUR),
        invitedLinkGeneration: "gen_0",
        linkGeneration: "gen_1",
      },
    });

    const result = await requestReviewerInvite(input, world.deps);

    expect(result.sent).toBe(true);
    expect(world.reviewer?.invitedLinkGeneration).toBe("gen_1");
  });

  it("refuses with the reset time once the Invite email ceiling is reached", async () => {
    const world = fakeWorld({ inviteCeilingReached: true });

    const error = await requestReviewerInvite(input, world.deps).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(InviteEmailCeilingReachedError);
    expect(error).toHaveProperty("reason", "invite_email_ceiling_reached");
    expect(error).toHaveProperty(
      "resetsAt",
      new Date(NOW.getTime() + 5 * HOUR),
    );
    expect(world.reviewer?.invitedAt).toBeNull();
    expect(world.units).toEqual([]);
    expect(world.events).toEqual([]);
  });

  it("sends nothing and moves nothing once the Email ceiling is reached, without refusing", async () => {
    const world = fakeWorld({ emailCeilingReached: true });

    const result = await requestReviewerInvite(input, world.deps);

    expect(result).toEqual({
      sent: false,
      reason: "email_ceiling_reached",
      resetsAt: new Date("2027-01-01T00:00:00.000Z"),
    });
    expect(world.reviewer?.invitedAt).toBeNull();
    expect(world.inviteCharges).toEqual([]);
    expect(world.units).toEqual([]);
    expect(world.events).toEqual([]);
    expect(world.announcements).toEqual(["org_1"]);
  });

  it("leaves the link free to send and counts no Email ceiling unit when the email cannot be handed on", async () => {
    const previous = new Date(NOW.getTime() - 25 * HOUR);
    const world = fakeWorld({
      reviewer: { invitedAt: previous, invitedLinkGeneration: "gen_0" },
    });
    const outage = new Error("Inngest is unreachable");

    await expect(
      requestReviewerInvite(input, {
        ...world.deps,
        sendEvent: async () => {
          throw outage;
        },
      }),
    ).rejects.toBe(outage);

    expect(world.reviewer?.invitedAt).toEqual(previous);
    expect(world.reviewer?.invitedLinkGeneration).toBe("gen_0");
    expect(world.units).toEqual([]);

    const retry = await requestReviewerInvite(input, world.deps);
    expect(retry.sent).toBe(true);
  });

  it("records one invite when two sends race for the same link", async () => {
    const world = fakeWorld();

    const results = await Promise.allSettled([
      requestReviewerInvite(input, world.deps),
      requestReviewerInvite(input, world.deps),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(world.events).toHaveLength(1);
    expect(world.units).toHaveLength(1);
  });
});
