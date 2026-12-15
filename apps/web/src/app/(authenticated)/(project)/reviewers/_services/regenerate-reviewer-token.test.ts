import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import crypto from "crypto";
import { buildReviewerLink } from "@/app/_domains/project/_helpers/reviewer-link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { regenerateReviewerToken } from "./regenerate-reviewer-token";

type FakeDb = NonNullable<Parameters<typeof regenerateReviewerToken>[1]>;

type FakeReviewer = {
  videoId: string | null;
  linkGeneration?: string;
  project: { organizationId: string; domain: string };
};

function fakeDb(
  reviewer: FakeReviewer | null,
  membership: { id: string } | null,
) {
  return {
    reviewer: {
      findUnique: vi.fn().mockResolvedValue(reviewer),
      update: vi.fn().mockResolvedValue({ id: "reviewer_1" }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
  } as unknown as FakeDb;
}

const input = { reviewerId: "reviewer_1", userId: "user_1" };
const project = { organizationId: "org_1", domain: "example.com" };
const widgetReviewer = {
  videoId: null,
  linkGeneration: "generation_1",
  project,
};

describe("regenerateReviewerToken", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reports an unknown reviewer as not found", async () => {
    await expect(
      regenerateReviewerToken(input, fakeDb(null, { id: "member_1" })),
    ).rejects.toThrow(new NotFoundError("Reviewer not found."));
  });

  it("reports a Reviewer of a Video as not found and leaves its secret alone", async () => {
    const db = fakeDb({ videoId: "video_1", project }, { id: "member_1" });

    await expect(regenerateReviewerToken(input, db)).rejects.toThrow(
      new NotFoundError("Reviewer not found."),
    );
    expect(db.reviewer.update).not.toHaveBeenCalled();
  });

  it("refuses a caller who is not an owner or an admin of the reviewer's organization", async () => {
    const db = fakeDb(widgetReviewer, null);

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

  it("stores only the hash of the token carried by the link it returns", async () => {
    const db = fakeDb(widgetReviewer, { id: "member_1" });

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
    const db = fakeDb(widgetReviewer, { id: "member_1" });

    const result = await regenerateReviewerToken(input, db);

    const [{ data }] = vi.mocked(db.reviewer.update).mock.calls[0] as [
      { data: { tokenEncrypted: string } },
    ];
    expect(
      buildReviewerLink({
        domain: "example.com",
        tokenEncrypted: data.tokenEncrypted,
      }),
    ).toBe(result.shareUrl);
  });

  it("replaces the link generation value in the same write, killing every Feedback link", async () => {
    const db = fakeDb(widgetReviewer, { id: "member_1" });

    await regenerateReviewerToken(input, db);

    expect(db.reviewer.update).toHaveBeenCalledTimes(1);
    const [{ data }] = vi.mocked(db.reviewer.update).mock.calls[0] as [
      { data: { linkGeneration: string } },
    ];
    expect(data.linkGeneration).toEqual(expect.any(String));
    expect(data.linkGeneration).not.toBe(widgetReviewer.linkGeneration);
  });
});
