import { generateReviewerToken } from "@/app/_domains/project/_helpers/reviewer-link";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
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
          extraOrigins: ["mysite-*.vercel.app", "staging.agency.com"],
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

  describe("for another URL", () => {
    function linkFor(url: string, tokenEncrypted: string | null) {
      const db = fakeDb(widgetReviewer(tokenEncrypted), { id: "member_1" });
      return getReviewerLink({ ...input, url }, db);
    }

    it("sets the Reviewer token on a page of an Extra origin, keeping path, query and fragment", async () => {
      const token = generateReviewerToken();

      const result = await linkFor(
        "https://mysite-pr-12.vercel.app/pricing?plan=pro#faq",
        token.encrypted,
      );

      expect(result.shareUrl).toBe(
        `https://mysite-pr-12.vercel.app/pricing?plan=pro&ff_token=${token.raw}#faq`,
      );
    });

    it("replaces an ff_token already in the URL", async () => {
      const token = generateReviewerToken();

      const result = await linkFor(
        "https://staging.agency.com/?ff_token=old&lang=en",
        token.encrypted,
      );

      expect(result.shareUrl).toBe(
        `https://staging.agency.com/?ff_token=${token.raw}&lang=en`,
      );
    });

    it("keeps the scheme and the port", async () => {
      const token = generateReviewerToken();

      const result = await linkFor(
        "http://blog.example.com:8080/a",
        token.encrypted,
      );

      expect(result.shareUrl).toBe(
        `http://blog.example.com:8080/a?ff_token=${token.raw}`,
      );
    });

    it("reads a URL without a scheme as https", async () => {
      const token = generateReviewerToken();

      const result = await linkFor("staging.agency.com/about", token.encrypted);

      expect(result.shareUrl).toBe(
        `https://staging.agency.com/about?ff_token=${token.raw}`,
      );
    });

    it("reads localhost with a port as http, a host and a port", async () => {
      const token = generateReviewerToken();

      const result = await linkFor("localhost:3000/checkout", token.encrypted);

      expect(result.shareUrl).toBe(
        `http://localhost:3000/checkout?ff_token=${token.raw}`,
      );
    });

    it("refuses a URL outside the Allowed origins, with no token in the error", async () => {
      const token = generateReviewerToken();

      const refusal = linkFor(
        "https://mysite-a.vercel.app.evil.com/",
        token.encrypted,
      );

      await expect(refusal).rejects.toThrow(
        new PreconditionFailedError(
          "This URL is not one of the project's allowed origins. Add it under Extra origins in Settings.",
        ),
      );
      const error: unknown = await refusal.catch((caught: unknown) => caught);
      expect(JSON.stringify(error)).not.toContain(token.raw);
      expect(String(error)).not.toContain(token.raw);
    });

    it.each(["ftp://staging.agency.com", "javascript:alert(1)", "http://"])(
      "refuses %s, which is not an http or https URL",
      async (url) => {
        await expect(
          linkFor(url, generateReviewerToken().encrypted),
        ).rejects.toThrow(
          new BadRequestError("Enter a URL starting with http:// or https://."),
        );
      },
    );

    it("keeps the refusals of Copy link for a Reviewer of a Video", async () => {
      const db = fakeDb(
        { projectId: "project_1", videoId: "video_1", tokenEncrypted: null },
        { id: "member_1" },
      );

      await expect(
        getReviewerLink({ ...input, url: "https://example.com" }, db),
      ).rejects.toThrow(new NotFoundError("Reviewer not found."));
    });

    it("keeps the refusals of Copy link for a caller who is not an owner or an admin", async () => {
      const db = fakeDb(
        widgetReviewer(generateReviewerToken().encrypted),
        null,
      );

      await expect(
        getReviewerLink({ ...input, url: "https://example.com" }, db),
      ).rejects.toThrow(new ForbiddenError("Access denied."));
    });

    it("answers reviewer_link_unavailable for a token that cannot be rebuilt", async () => {
      await expect(
        linkFor("https://staging.agency.com", null),
      ).rejects.toBeInstanceOf(ReviewerLinkUnavailableError);
    });
  });
});
