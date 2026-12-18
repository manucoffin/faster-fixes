import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ReviewerEmailTakenError } from "../_helpers/reviewer-email-taken-error";
import { ReviewerNotEditableError } from "../_helpers/reviewer-not-editable-error";
import { fingerprintReviewerEmail } from "../_helpers/stop-link";
import { updateReviewer } from "./update-reviewer";

type FakeDb = NonNullable<Parameters<typeof updateReviewer>[1]>;

type FakeReviewer = {
  id: string;
  projectId: string;
  videoId: string | null;
  createdVia: string;
  name: string;
  email: string | null;
  isActive: boolean;
  token: string;
  tokenEncrypted: string | null;
  linkGeneration: string;
  stoppedEmailFingerprints: string[];
  pendingEmail: string | null;
  pendingEmailRequestedAt: Date | null;
  emailConfirmedAt: Date | null;
  invitedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type World = {
  reviewers: FakeReviewer[];
  membership: { id: string } | null;
};

const project = {
  id: "project_1",
  name: "Client site",
  organizationId: "org_1",
  domain: "example.com",
};

// The row as the read select shapes it, from the in-memory Reviewer.
function asRead(reviewer: FakeReviewer) {
  return {
    id: reviewer.id,
    name: reviewer.name,
    email: reviewer.email,
    isActive: reviewer.isActive,
    createdVia: reviewer.createdVia,
    tokenEncrypted: reviewer.tokenEncrypted,
    stoppedEmailFingerprints: reviewer.stoppedEmailFingerprints,
    invitedAt: reviewer.invitedAt,
    createdAt: reviewer.createdAt,
    updatedAt: reviewer.updatedAt,
    project: { id: project.id, name: project.name, domain: project.domain },
    video: reviewer.videoId ? { id: reviewer.videoId, title: "Demo" } : null,
  };
}

// A small in-memory world applying the queries of the service.
function fakeDb(world: World) {
  const find = (id: string) => world.reviewers.find((r) => r.id === id);
  return {
    project: {
      findUnique: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(where.id === project.id ? project : null),
      ),
    },
    member: { findFirst: vi.fn().mockResolvedValue(world.membership) },
    reviewer: {
      findUnique: vi.fn(
        ({ where, select }: { where: { id: string }; select: object }) => {
          const reviewer = find(where.id);
          if (!reviewer) return Promise.resolve(null);
          return Promise.resolve(
            "project" in select ? asRead(reviewer) : reviewer,
          );
        },
      ),
      findFirst: vi.fn(
        ({
          where,
        }: {
          where: { projectId: string; email: string; id?: { not: string } };
        }) =>
          Promise.resolve(
            world.reviewers.find(
              (r) =>
                r.projectId === where.projectId &&
                r.email === where.email &&
                r.videoId === null &&
                r.id !== where.id?.not,
            ) ?? null,
          ),
      ),
      update: vi.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: {
            name?: string;
            email?: string | null;
            isActive?: boolean;
            pendingEmail?: null;
            pendingEmailRequestedAt?: null;
            emailConfirmedAt?: null;
          };
        }) => {
          const reviewer = find(where.id)!;
          // Prisma leaves a field given as `undefined` as it is.
          if (data.name !== undefined) reviewer.name = data.name;
          if (data.email !== undefined) reviewer.email = data.email;
          if (data.isActive !== undefined) reviewer.isActive = data.isActive;
          if (data.pendingEmail !== undefined) {
            reviewer.pendingEmail = data.pendingEmail;
          }
          if (data.pendingEmailRequestedAt !== undefined) {
            reviewer.pendingEmailRequestedAt = data.pendingEmailRequestedAt;
          }
          if (data.emailConfirmedAt !== undefined) {
            reviewer.emailConfirmedAt = data.emailConfirmedAt;
          }
          reviewer.updatedAt = new Date("2026-12-15T12:00:00Z");
          return Promise.resolve(asRead(reviewer));
        },
      ),
    },
  } as unknown as FakeDb;
}

function reviewer(overrides: Partial<FakeReviewer> = {}): FakeReviewer {
  return {
    id: "reviewer_1",
    projectId: "project_1",
    videoId: null,
    createdVia: "member",
    name: "Marie",
    email: null,
    isActive: true,
    token: "hash_1",
    tokenEncrypted: null,
    linkGeneration: "generation_1",
    stoppedEmailFingerprints: [],
    pendingEmail: null,
    pendingEmailRequestedAt: null,
    emailConfirmedAt: null,
    invitedAt: null,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    updatedAt: new Date("2026-12-01T00:00:00Z"),
    ...overrides,
  };
}

const user = { actor: { kind: "user" as const, userId: "user_1" } };
const token = {
  actor: { kind: "api" as const, apiTokenId: "token_1" },
  projectIds: ["project_1"],
};
const admin = { id: "member_1" };

describe("updateReviewer", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("renames a Reviewer and changes nothing else", async () => {
    const marie = reviewer();
    const db = fakeDb({ reviewers: [marie], membership: admin });

    const result = await updateReviewer(
      { reviewerId: "reviewer_1", name: "Marie Curie", ...user },
      db,
    );

    expect(result.name).toBe("Marie Curie");
    expect(marie).toEqual(
      reviewer({
        name: "Marie Curie",
        updatedAt: new Date("2026-12-15T12:00:00Z"),
      }),
    );
  });

  it("adds an address, trimmed and in lower case", async () => {
    const marie = reviewer();
    const db = fakeDb({ reviewers: [marie], membership: admin });

    await updateReviewer(
      { reviewerId: "reviewer_1", email: " Marie@Example.com ", ...user },
      db,
    );

    expect(marie.email).toBe("marie@example.com");
  });

  it.each([
    ["an empty string", ""],
    ["null", null],
  ])("removes the address given %s", async (_, email) => {
    const marie = reviewer({ email: "marie@example.com" });
    const db = fakeDb({ reviewers: [marie], membership: admin });

    await updateReviewer({ reviewerId: "reviewer_1", email, ...user }, db);

    expect(marie.email).toBeNull();
  });

  it("deactivates and restores a Reviewer, keeping their link", async () => {
    const marie = reviewer();
    const db = fakeDb({ reviewers: [marie], membership: admin });

    const deactivated = await updateReviewer(
      { reviewerId: "reviewer_1", active: false, ...user },
      db,
    );
    expect(deactivated.isActive).toBe(false);
    expect(marie).toMatchObject({
      token: "hash_1",
      linkGeneration: "generation_1",
    });

    const restored = await updateReviewer(
      { reviewerId: "reviewer_1", active: true, ...user },
      db,
    );
    expect(restored.isActive).toBe(true);
    expect(marie).toMatchObject({
      token: "hash_1",
      linkGeneration: "generation_1",
    });
  });

  it("applies the name, the address and the status in one write", async () => {
    const marie = reviewer();
    const db = fakeDb({ reviewers: [marie], membership: admin });

    await updateReviewer(
      {
        reviewerId: "reviewer_1",
        name: "Marie Curie",
        email: "marie@example.com",
        active: false,
        ...user,
      },
      db,
    );

    expect(marie).toMatchObject({
      name: "Marie Curie",
      email: "marie@example.com",
      isActive: false,
    });
    expect(db.reviewer.update).toHaveBeenCalledTimes(1);
  });

  it("changes nothing, the name included, when the address is taken", async () => {
    const paul = reviewer({
      id: "reviewer_0",
      name: "Paul",
      email: "shared@example.com",
      isActive: false,
    });
    const marie = reviewer();
    const db = fakeDb({ reviewers: [paul, marie], membership: admin });

    await expect(
      updateReviewer(
        {
          reviewerId: "reviewer_1",
          name: "Marie Curie",
          email: "Shared@example.com",
          ...user,
        },
        db,
      ),
    ).rejects.toThrow(
      new ReviewerEmailTakenError({
        id: "reviewer_0",
        name: "Paul",
        isActive: false,
      }),
    );
    expect(marie).toEqual(reviewer());
  });

  it("sets again an address that used the Stop link, which still receives nothing", async () => {
    const marie = reviewer();
    marie.stoppedEmailFingerprints = [
      fingerprintReviewerEmail("marie@example.com"),
    ];
    const db = fakeDb({ reviewers: [marie], membership: admin });

    await expect(
      updateReviewer(
        { reviewerId: "reviewer_1", email: "marie@example.com", ...user },
        db,
      ),
    ).resolves.toMatchObject({ receivesEmails: false });
  });

  it("accepts the Reviewer's own address again", async () => {
    const marie = reviewer({ email: "marie@example.com" });
    const db = fakeDb({ reviewers: [marie], membership: admin });

    await expect(
      updateReviewer(
        { reviewerId: "reviewer_1", email: "MARIE@example.com", ...user },
        db,
      ),
    ).resolves.toMatchObject({ email: "marie@example.com" });
  });

  it("reads the Reviewer back unchanged for an empty patch", async () => {
    const marie = reviewer();
    const db = fakeDb({ reviewers: [marie], membership: admin });

    await expect(
      updateReviewer({ reviewerId: "reviewer_1", ...user }, db),
    ).resolves.toMatchObject({ id: "reviewer_1", name: "Marie" });
    expect(db.reviewer.update).not.toHaveBeenCalled();
    expect(marie).toEqual(reviewer());
  });

  // What a Reviewer left on the card: a self-confirmed address and a new one
  // still awaiting its confirmation.
  const selfConfirmed = {
    email: "marie@example.com",
    emailConfirmedAt: new Date("2026-12-10T00:00:00Z"),
    pendingEmail: "marie@new.example.com",
    pendingEmailRequestedAt: new Date("2026-12-14T00:00:00Z"),
  };

  it.each([
    ["changes", "dana@example.com", "dana@example.com"],
    ["removes", null, null],
    ["sets again", "marie@example.com", "marie@example.com"],
  ])(
    "empties the address awaiting confirmation and the confirmed time when a Member %s the address",
    async (_, email, expected) => {
      const marie = reviewer(selfConfirmed);
      const db = fakeDb({ reviewers: [marie], membership: admin });

      await updateReviewer({ reviewerId: "reviewer_1", email, ...user }, db);

      expect(marie).toMatchObject({
        email: expected,
        pendingEmail: null,
        pendingEmailRequestedAt: null,
        emailConfirmedAt: null,
      });
    },
  );

  it("empties what the Reviewer was confirming when an API caller sets an address", async () => {
    const marie = reviewer({
      pendingEmail: "marie@example.com",
      pendingEmailRequestedAt: new Date("2026-12-14T00:00:00Z"),
    });
    const db = fakeDb({ reviewers: [marie], membership: null });

    await updateReviewer(
      { reviewerId: "reviewer_1", email: "dana@example.com", ...token },
      db,
    );

    expect(marie).toMatchObject({
      email: "dana@example.com",
      pendingEmail: null,
      pendingEmailRequestedAt: null,
    });
  });

  it("leaves what the Reviewer confirmed and is confirming when the patch does not touch the address", async () => {
    const marie = reviewer(selfConfirmed);
    const db = fakeDb({ reviewers: [marie], membership: admin });

    await updateReviewer(
      { reviewerId: "reviewer_1", name: "Marie Curie", active: false, ...user },
      db,
    );

    expect(marie).toMatchObject({ name: "Marie Curie", ...selfConfirmed });
  });

  it.each([
    ["null", null],
    ["an empty string", ""],
  ])(
    "removes the address of a Reviewer of a Video given %s",
    async (_, email) => {
      const visitor = reviewer({
        createdVia: "video",
        videoId: "video_1",
        name: "Visitor",
        ...selfConfirmed,
      });
      const db = fakeDb({ reviewers: [visitor], membership: admin });

      const result = await updateReviewer(
        { reviewerId: "reviewer_1", email, ...user },
        db,
      );

      expect(result).toMatchObject({ email: null, receivesEmails: false });
      expect(visitor).toMatchObject({
        name: "Visitor",
        email: null,
        pendingEmail: null,
        pendingEmailRequestedAt: null,
        emailConfirmedAt: null,
      });
    },
  );

  it("refuses an address for a Reviewer of a Video, and changes nothing", async () => {
    const visitor = reviewer({
      createdVia: "video",
      videoId: "video_1",
      ...selfConfirmed,
    });
    const db = fakeDb({ reviewers: [visitor], membership: admin });

    const refusal = updateReviewer(
      {
        reviewerId: "reviewer_1",
        email: "someone@example.com",
        active: false,
        ...user,
      },
      db,
    );

    await expect(refusal).rejects.toMatchObject({
      reason: "reviewer_not_editable",
      fields: ["email"],
    });
    expect(visitor).toEqual(
      reviewer({ createdVia: "video", videoId: "video_1", ...selfConfirmed }),
    );
  });

  it("refuses removing the address of the import Reviewer", async () => {
    const importer = reviewer({ createdVia: "import" });
    const db = fakeDb({ reviewers: [importer], membership: admin });

    await expect(
      updateReviewer({ reviewerId: "reviewer_1", email: null, ...user }, db),
    ).rejects.toMatchObject({
      reason: "reviewer_not_editable",
      fields: ["email"],
    });
  });

  it.each(["video", "import"])(
    "refuses the name and the address of a %s Reviewer, and changes nothing",
    async (createdVia) => {
      const other = reviewer({
        createdVia,
        videoId: createdVia === "video" ? "video_1" : null,
        name: "Visitor",
      });
      const db = fakeDb({ reviewers: [other], membership: admin });

      const refusal = updateReviewer(
        {
          reviewerId: "reviewer_1",
          name: "Someone",
          email: "someone@example.com",
          active: false,
          ...user,
        },
        db,
      );

      await expect(refusal).rejects.toThrow(ReviewerNotEditableError);
      await expect(refusal).rejects.toMatchObject({
        reason: "reviewer_not_editable",
        fields: ["name", "email"],
      });
      expect(other).toMatchObject({ name: "Visitor", isActive: true });
    },
  );

  it.each(["video", "import"])(
    "deactivates a %s Reviewer",
    async (createdVia) => {
      const other = reviewer({
        createdVia,
        videoId: createdVia === "video" ? "video_1" : null,
      });
      const db = fakeDb({ reviewers: [other], membership: admin });

      await updateReviewer(
        { reviewerId: "reviewer_1", active: false, ...user },
        db,
      );

      expect(other.isActive).toBe(false);
    },
  );

  it("refuses a Member who is not an owner or an admin", async () => {
    const marie = reviewer();
    const db = fakeDb({ reviewers: [marie], membership: null });

    await expect(
      updateReviewer(
        { reviewerId: "reviewer_1", name: "Marie Curie", ...user },
        db,
      ),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
    expect(marie).toEqual(reviewer());
  });

  it("lets an API token update a Reviewer in a Project it covers", async () => {
    const marie = reviewer();
    const db = fakeDb({ reviewers: [marie], membership: null });

    await updateReviewer(
      { reviewerId: "reviewer_1", name: "Marie Curie", ...token },
      db,
    );

    expect(marie.name).toBe("Marie Curie");
  });

  it("reports a Reviewer outside the API token's Projects as not found", async () => {
    const marie = reviewer();
    const db = fakeDb({ reviewers: [marie], membership: null });

    await expect(
      updateReviewer(
        {
          reviewerId: "reviewer_1",
          active: false,
          ...token,
          projectIds: ["project_2"],
        },
        db,
      ),
    ).rejects.toThrow(NotFoundError);
    expect(marie.isActive).toBe(true);
  });

  it("reports an unknown Reviewer as not found", async () => {
    const db = fakeDb({ reviewers: [], membership: admin });

    await expect(
      updateReviewer({ reviewerId: "reviewer_1", active: false, ...user }, db),
    ).rejects.toThrow(new NotFoundError("Reviewer not found."));
  });
});
