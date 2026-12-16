import { generateReviewerToken } from "@/app/_domains/project/_helpers/reviewer-link";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getReviewerLink } from "./get-reviewer-link";
import { ReviewerLinkUnavailableError } from "@/app/_domains/project/_helpers/reviewer-link-unavailable-error";

type FakeDb = NonNullable<Parameters<typeof getReviewerLink>[1]>;

type FakeReviewer = {
  projectId: string;
  videoId: string | null;
  tokenEncrypted: string | null;
};

function fakeDb(
  reviewer: FakeReviewer | null,
  membership: { id: string } | null,
) {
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
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    reviewer: { findUnique: vi.fn().mockResolvedValue(reviewer) },
  } as unknown as FakeDb;
}

const user = { actor: { kind: "user" as const, userId: "user_1" } };
const input = { reviewerId: "reviewer_1", ...user };

function widgetReviewer(tokenEncrypted: string | null): FakeReviewer {
  return { projectId: "project_1", videoId: null, tokenEncrypted };
}

describe("getReviewerLink", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the Reviewer link on the Project's domain", async () => {
    const token = generateReviewerToken();
    const db = fakeDb(widgetReviewer(token.encrypted), { id: "member_1" });

    const result = await getReviewerLink(input, db);

    expect(result).toEqual({
      id: "reviewer_1",
      shareUrl: `https://example.com?ff_token=${token.raw}`,
    });
  });

  it("returns the same link every time", async () => {
    const token = generateReviewerToken();
    const db = fakeDb(widgetReviewer(token.encrypted), { id: "member_1" });

    const first = await getReviewerLink(input, db);
    const second = await getReviewerLink(input, db);

    expect(second.shareUrl).toBe(first.shareUrl);
  });

  it("gives the link to an API token covering the Project", async () => {
    const token = generateReviewerToken();
    const db = fakeDb(widgetReviewer(token.encrypted), null);

    const result = await getReviewerLink(
      {
        reviewerId: "reviewer_1",
        actor: { kind: "api", apiTokenId: "token_1" },
        projectIds: ["project_1"],
      },
      db,
    );

    expect(result.shareUrl).toContain(token.raw);
  });

  it("refuses a caller who is not an owner or an admin of the organization", async () => {
    const db = fakeDb(widgetReviewer(generateReviewerToken().encrypted), null);

    await expect(getReviewerLink(input, db)).rejects.toThrow(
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

  it("reports a Reviewer of a Video as not found", async () => {
    const db = fakeDb(
      { projectId: "project_1", videoId: "video_1", tokenEncrypted: null },
      { id: "member_1" },
    );

    await expect(getReviewerLink(input, db)).rejects.toThrow(
      new NotFoundError("Reviewer not found."),
    );
  });

  it("reports an unknown Reviewer as not found", async () => {
    await expect(
      getReviewerLink(input, fakeDb(null, { id: "member_1" })),
    ).rejects.toThrow(new NotFoundError("Reviewer not found."));
  });

  it("answers reviewer_link_unavailable for a Reviewer holding a hash only", async () => {
    const db = fakeDb(widgetReviewer(null), { id: "member_1" });

    await expect(getReviewerLink(input, db)).rejects.toMatchObject({
      reason: "reviewer_link_unavailable",
      code: "BAD_REQUEST",
    });
  });

  it("answers reviewer_link_unavailable once the stored value no longer decrypts", async () => {
    const token = generateReviewerToken();
    vi.stubEnv("BETTER_AUTH_SECRET", "another-auth-secret");
    const db = fakeDb(widgetReviewer(token.encrypted), { id: "member_1" });

    await expect(getReviewerLink(input, db)).rejects.toBeInstanceOf(
      ReviewerLinkUnavailableError,
    );
  });
});
