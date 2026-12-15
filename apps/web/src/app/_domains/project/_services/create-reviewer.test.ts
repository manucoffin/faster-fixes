import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import crypto from "crypto";
import { buildReviewerLink } from "@/app/_domains/project/_helpers/reviewer-link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createReviewer } from "./create-reviewer";
import { ReviewerEmailTakenError } from "../_helpers/reviewer-email-taken-error";

type FakeDb = NonNullable<Parameters<typeof createReviewer>[1]>;
type InviteDeps = NonNullable<Parameters<typeof createReviewer>[2]>;

type FakeReviewer = {
  id: string;
  projectId: string;
  videoId: string | null;
  name: string;
  email: string | null;
  isActive: boolean;
};

// Applies the address lookup of the service, as the database would.
function fakeDb(
  project: { id: string; organizationId: string; domain: string } | null,
  membership: { id: string } | null,
  reviewers: FakeReviewer[] = [],
) {
  return {
    project: { findUnique: vi.fn().mockResolvedValue(project) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    reviewer: {
      findFirst: vi.fn(
        ({ where }: { where: { projectId: string; email: string } }) =>
          Promise.resolve(
            reviewers.find(
              (r) =>
                r.projectId === where.projectId &&
                r.email === where.email &&
                r.videoId === null,
            ) ?? null,
          ),
      ),
      create: vi
        .fn()
        .mockImplementation(
          ({ data }: { data: { name: string; email: string | null } }) =>
            Promise.resolve({
              id: "reviewer_1",
              name: data.name,
              email: data.email,
            }),
        ),
    },
  } as unknown as FakeDb;
}

const user = { actor: { kind: "user" as const, userId: "user_1" } };
const token = {
  actor: { kind: "api" as const, apiTokenId: "token_1" },
  projectIds: ["project_1"],
};
const input = { projectId: "project_1", name: "Marie", ...user };
const project = {
  id: "project_1",
  organizationId: "org_1",
  domain: "example.com",
};

function existing(overrides: Partial<FakeReviewer> = {}): FakeReviewer {
  return {
    id: "reviewer_0",
    projectId: "project_1",
    videoId: null,
    name: "Paul",
    email: "marie@example.com",
    isActive: true,
    ...overrides,
  };
}

function tokenOf(shareUrl: string) {
  return new URL(shareUrl).searchParams.get("ff_token")!;
}

describe("createReviewer", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reports an unknown project as not found", async () => {
    await expect(
      createReviewer(input, fakeDb(null, { id: "member_1" })),
    ).rejects.toThrow(new NotFoundError("Project not found."));
  });

  it("refuses a caller who is not an owner or an admin of the organization", async () => {
    const db = fakeDb(project, null);

    await expect(createReviewer(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(db.member.findFirst).toHaveBeenCalledWith({
      where: {
        organizationId: "org_1",
        userId: "user_1",
        role: { in: ["owner", "admin"] },
      },
    });
  });

  it("records a Member's Reviewer as brought by the dashboard and a token's as brought by the API", async () => {
    const byMember = fakeDb(project, { id: "member_1" });
    const byToken = fakeDb(project, null);

    await createReviewer(input, byMember);
    await createReviewer(
      { projectId: "project_1", name: "Paul", ...token },
      byToken,
    );

    expect(
      vi.mocked(byMember.reviewer.create).mock.calls[0]![0].data.createdVia,
    ).toBe("member");
    expect(
      vi.mocked(byToken.reviewer.create).mock.calls[0]![0].data.createdVia,
    ).toBe("api");
  });

  it("stores the hash and the encrypted token, never the token in clear", async () => {
    const db = fakeDb(project, { id: "member_1" });

    const result = await createReviewer(input, db);

    const token = tokenOf(result.shareUrl);
    const { data } = vi.mocked(db.reviewer.create).mock.calls[0]![0];
    expect(data.token).toBe(
      crypto.createHash("sha256").update(token).digest("hex"),
    );
    expect(data.tokenEncrypted).toEqual(expect.any(String));
    expect(JSON.stringify(data)).not.toContain(token);
  });

  it("returns the Reviewer link on the project domain, the one rebuilt later", async () => {
    const db = fakeDb(project, { id: "member_1" });

    const result = await createReviewer(input, db);

    expect(result).toMatchObject({ id: "reviewer_1", name: "Marie" });
    expect(result.shareUrl.startsWith("https://example.com?ff_token=")).toBe(
      true,
    );
    const { data } = vi.mocked(db.reviewer.create).mock.calls[0]![0];
    expect(
      buildReviewerLink({
        domain: "example.com",
        tokenEncrypted: data.tokenEncrypted ?? null,
      }),
    ).toBe(result.shareUrl);
  });

  it("creates a Reviewer with no address when none is given", async () => {
    const db = fakeDb(project, { id: "member_1" });

    const result = await createReviewer({ ...input, email: "" }, db);

    expect(result.email).toBeNull();
  });

  it("stores the address trimmed and in lower case", async () => {
    const db = fakeDb(project, { id: "member_1" });

    const result = await createReviewer(
      { ...input, email: "  Marie@Example.COM " },
      db,
    );

    expect(result.email).toBe("marie@example.com");
  });

  it("refuses an address another Reviewer of the Project holds, whatever its case, and names them", async () => {
    const db = fakeDb(project, { id: "member_1" }, [existing()]);

    const refusal = createReviewer(
      { ...input, email: "MARIE@example.com" },
      db,
    );

    await expect(refusal).rejects.toThrow(
      new ReviewerEmailTakenError({
        id: "reviewer_0",
        name: "Paul",
        isActive: true,
      }),
    );
    await expect(refusal).rejects.toMatchObject({
      reason: "reviewer_email_taken",
      existingReviewer: { id: "reviewer_0", name: "Paul", isActive: true },
    });
    expect(db.reviewer.create).not.toHaveBeenCalled();
  });

  it("says when the Reviewer holding the address is deactivated, so it is restored", async () => {
    const db = fakeDb(project, { id: "member_1" }, [
      existing({ isActive: false }),
    ]);

    await expect(
      createReviewer({ ...input, email: "marie@example.com" }, db),
    ).rejects.toThrow(
      "Paul already uses this email address and is deactivated. Restore them instead.",
    );
  });

  it("accepts an address a Reviewer of another Project holds", async () => {
    const db = fakeDb(project, { id: "member_1" }, [
      existing({ projectId: "project_2" }),
    ]);

    const result = await createReviewer(
      { ...input, email: "marie@example.com" },
      db,
    );

    expect(result.email).toBe("marie@example.com");
  });

  it("lets an API token create a Reviewer with an address in a Project it covers", async () => {
    const db = fakeDb(project, null);

    const result = await createReviewer(
      {
        projectId: "project_1",
        name: "Marie",
        email: "marie@example.com",
        ...token,
      },
      db,
    );

    expect(result.email).toBe("marie@example.com");
    expect(db.member.findFirst).not.toHaveBeenCalled();
  });

  it("reports a Project an API token does not cover as not found", async () => {
    const db = fakeDb(project, null);

    await expect(
      createReviewer(
        { projectId: "project_1", name: "Marie", ...token, projectIds: [] },
        db,
      ),
    ).rejects.toThrow(new NotFoundError("Project not found."));
    expect(db.reviewer.create).not.toHaveBeenCalled();
  });

  describe('with "Send the link by email"', () => {
    const NOW = new Date("2026-12-15T12:00:00.000Z");
    const withAddress = { ...input, email: "marie@example.com" };

    /**
     * The created Reviewer kept in memory, so the Invite email that leaves
     * with the creation reads it, with the ceilings and the emails handed to
     * the background function collected.
     */
    function fakeWorld({
      emailCeilingReached = false,
      inviteCeilingReached = false,
    } = {}) {
      let stored: Record<string, unknown> | null = null;
      const units: string[] = [];
      const events: { reviewerId: string; invitedByUserId?: string }[] = [];

      const db = {
        project: { findUnique: vi.fn().mockResolvedValue(project) },
        member: { findFirst: vi.fn().mockResolvedValue({ id: "member_1" }) },
        reviewer: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
            stored = {
              id: "reviewer_1",
              videoId: null,
              isActive: true,
              stoppedEmailFingerprints: [],
              linkGeneration: "gen_1",
              invitedAt: null,
              invitedLinkGeneration: null,
              ...data,
            };
            return { ...stored };
          }),
          findUnique: vi.fn(async () => (stored ? { ...stored } : null)),
          updateMany: vi.fn(async ({ data }: { data: object }) => {
            Object.assign(stored!, data);
            return { count: 1 };
          }),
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
          resetAt: NOW.getTime() + 60 * 60 * 1000,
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

      return { db, inviteDeps, units, events, stored: () => stored };
    }

    it("sends nothing when the box is unchecked", async () => {
      const { db, inviteDeps, events, units, stored } = fakeWorld();

      const result = await createReviewer(withAddress, db, inviteDeps);

      expect(result.invite).toBeNull();
      expect(events).toEqual([]);
      expect(units).toEqual([]);
      expect(stored()).toMatchObject({ invitedAt: null });
    });

    it("sends the Invite email with the creation, counted by the Email ceiling", async () => {
      const { db, inviteDeps, events, units, stored } = fakeWorld();

      const result = await createReviewer(
        { ...withAddress, sendInvite: true },
        db,
        inviteDeps,
      );

      expect(result.invite).toEqual({ sent: true, invitedAt: NOW });
      expect(events).toEqual([
        { reviewerId: "reviewer_1", invitedByUserId: "user_1" },
      ]);
      expect(units).toEqual(["org_1"]);
      expect(stored()).toMatchObject({ invitedAt: NOW });
    });

    it("sends nothing without an address, even with the box checked", async () => {
      const { db, inviteDeps, events } = fakeWorld();

      const result = await createReviewer(
        { ...input, sendInvite: true },
        db,
        inviteDeps,
      );

      expect(result.invite).toBeNull();
      expect(events).toEqual([]);
    });

    it("creates the Reviewer and says why when the Email ceiling is reached", async () => {
      const { db, inviteDeps, events, units, stored } = fakeWorld({
        emailCeilingReached: true,
      });

      const result = await createReviewer(
        { ...withAddress, sendInvite: true },
        db,
        inviteDeps,
      );

      expect(result.id).toBe("reviewer_1");
      expect(result.invite).toEqual({
        sent: false,
        reason: "email_ceiling_reached",
        resetsAt: new Date("2027-01-01T00:00:00.000Z"),
      });
      expect(events).toEqual([]);
      expect(units).toEqual([]);
      expect(stored()).toMatchObject({ invitedAt: null });
    });

    it("creates the Reviewer and says the email was not sent when the Invite email ceiling is reached", async () => {
      const { db, inviteDeps, events, stored } = fakeWorld({
        inviteCeilingReached: true,
      });

      const result = await createReviewer(
        { ...withAddress, sendInvite: true },
        db,
        inviteDeps,
      );

      expect(result.shareUrl).toEqual(expect.any(String));
      expect(result.invite).toMatchObject({
        sent: false,
        reason: "invite_email_ceiling_reached",
        message: expect.stringContaining("daily limit of invite emails"),
        resetsAt: expect.any(Date),
      });
      expect(events).toEqual([]);
      expect(stored()).toMatchObject({ invitedAt: null });
    });
  });
});
