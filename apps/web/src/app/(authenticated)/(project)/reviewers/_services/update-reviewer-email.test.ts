import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { ReviewerEmailTakenError } from "./reviewer-email-taken-error";
import { updateReviewerEmail } from "./update-reviewer-email";

type FakeDb = NonNullable<Parameters<typeof updateReviewerEmail>[1]>;

type FakeReviewer = {
  id: string;
  projectId: string;
  videoId: string | null;
  name: string;
  email: string | null;
  isActive: boolean;
  token: string;
  linkGeneration: string;
};

type World = {
  reviewers: FakeReviewer[];
  membership: { id: string } | null;
  importedFeedbackOf?: string;
};

// A small in-memory world applying the queries of the service.
function fakeDb(world: World) {
  return {
    project: {
      findUnique: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({
          id: where.id,
          organizationId: "org_1",
          domain: "example.com",
        }),
      ),
    },
    member: { findFirst: vi.fn().mockResolvedValue(world.membership) },
    feedback: {
      findFirst: vi.fn(({ where }: { where: { reviewerId: string } }) =>
        Promise.resolve(
          where.reviewerId === world.importedFeedbackOf
            ? { id: "feedback_1" }
            : null,
        ),
      ),
    },
    reviewer: {
      findUnique: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(world.reviewers.find((r) => r.id === where.id) ?? null),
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
        ({ where, data }: { where: { id: string }; data: object }) => {
          const reviewer = world.reviewers.find((r) => r.id === where.id)!;
          Object.assign(reviewer, data);
          return Promise.resolve(reviewer);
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
    name: "Marie",
    email: null,
    isActive: true,
    token: "hash_1",
    linkGeneration: "generation_1",
    ...overrides,
  };
}

const user = { actor: { kind: "user" as const, userId: "user_1" } };
const token = {
  actor: { kind: "api" as const, apiTokenId: "token_1" },
  projectIds: ["project_1"],
};

describe("updateReviewerEmail", () => {
  it("adds an address, trimmed and in lower case, and changes nothing else", async () => {
    const marie = reviewer();
    const db = fakeDb({ reviewers: [marie], membership: { id: "member_1" } });

    await updateReviewerEmail(
      { reviewerId: "reviewer_1", email: " Marie@Example.com ", ...user },
      db,
    );

    expect(marie).toEqual(reviewer({ email: "marie@example.com" }));
  });

  it("changes an address", async () => {
    const marie = reviewer({ email: "old@example.com" });
    const db = fakeDb({ reviewers: [marie], membership: { id: "member_1" } });

    await updateReviewerEmail(
      { reviewerId: "reviewer_1", email: "new@example.com", ...user },
      db,
    );

    expect(marie.email).toBe("new@example.com");
  });

  it("removes the address when the field is cleared", async () => {
    const marie = reviewer({ email: "marie@example.com" });
    const db = fakeDb({ reviewers: [marie], membership: { id: "member_1" } });

    await updateReviewerEmail(
      { reviewerId: "reviewer_1", email: "", ...user },
      db,
    );

    expect(marie.email).toBeNull();
  });

  it("keeps a revoked Reviewer's address, so it stays taken", async () => {
    const paul = reviewer({
      id: "reviewer_0",
      name: "Paul",
      email: "shared@example.com",
      isActive: false,
    });
    const db = fakeDb({
      reviewers: [paul, reviewer()],
      membership: { id: "member_1" },
    });

    await expect(
      updateReviewerEmail(
        { reviewerId: "reviewer_1", email: "Shared@example.com", ...user },
        db,
      ),
    ).rejects.toThrow(
      new ReviewerEmailTakenError({
        id: "reviewer_0",
        name: "Paul",
        isActive: false,
      }),
    );
  });

  it("accepts the Reviewer's own address again", async () => {
    const marie = reviewer({ email: "marie@example.com" });
    const db = fakeDb({ reviewers: [marie], membership: { id: "member_1" } });

    await expect(
      updateReviewerEmail(
        { reviewerId: "reviewer_1", email: "MARIE@example.com", ...user },
        db,
      ),
    ).resolves.toEqual({ id: "reviewer_1", email: "marie@example.com" });
  });

  it("refuses a Member who is not an owner or an admin", async () => {
    const marie = reviewer();
    const db = fakeDb({ reviewers: [marie], membership: null });

    await expect(
      updateReviewerEmail(
        { reviewerId: "reviewer_1", email: "marie@example.com", ...user },
        db,
      ),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
    expect(marie.email).toBeNull();
  });

  it("lets an API token set the address of a Reviewer in a Project it covers", async () => {
    const marie = reviewer();
    const db = fakeDb({ reviewers: [marie], membership: null });

    await updateReviewerEmail(
      { reviewerId: "reviewer_1", email: "marie@example.com", ...token },
      db,
    );

    expect(marie.email).toBe("marie@example.com");
  });

  it("reports a Reviewer outside the API token's Projects as not found", async () => {
    const marie = reviewer();
    const db = fakeDb({ reviewers: [marie], membership: null });

    await expect(
      updateReviewerEmail(
        {
          reviewerId: "reviewer_1",
          email: "marie@example.com",
          ...token,
          projectIds: ["project_2"],
        },
        db,
      ),
    ).rejects.toThrow(NotFoundError);
    expect(marie.email).toBeNull();
  });

  it("gives no address to a Reviewer of a Video", async () => {
    const db = fakeDb({
      reviewers: [reviewer({ videoId: "video_1" })],
      membership: { id: "member_1" },
    });

    await expect(
      updateReviewerEmail(
        { reviewerId: "reviewer_1", email: "marie@example.com", ...user },
        db,
      ),
    ).rejects.toThrow(new NotFoundError("Reviewer not found."));
  });

  it("gives no address to the import Reviewer", async () => {
    const imported = reviewer({ name: "Imported feedback" });
    const db = fakeDb({
      reviewers: [imported],
      membership: { id: "member_1" },
      importedFeedbackOf: "reviewer_1",
    });

    await expect(
      updateReviewerEmail(
        { reviewerId: "reviewer_1", email: "marie@example.com", ...user },
        db,
      ),
    ).rejects.toThrow(BadRequestError);
    expect(imported.email).toBeNull();
  });
});
