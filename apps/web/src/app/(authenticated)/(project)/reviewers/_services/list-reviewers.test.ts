import { ForbiddenError } from "@/server/errors/domain-errors";
import { generateReviewerToken } from "@/app/_domains/project/_helpers/reviewer-link";
import { fingerprintReviewerEmail } from "@/app/_domains/project/_helpers/stop-link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listReviewers } from "./list-reviewers";

type FakeDb = NonNullable<Parameters<typeof listReviewers>[1]>;

type FakeReviewer = {
  id: string;
  name: string;
  token: string;
  tokenEncrypted: string | null;
  isActive: boolean;
  createdAt: Date;
  videoId: string | null;
  email: string | null;
  stoppedEmailFingerprints: string[];
  invitedAt: Date | null;
  feedback: { id: string }[];
  _count: { feedback: number };
};

function reviewer(
  id: string,
  videoId: string | null,
  overrides: Partial<FakeReviewer> = {},
): FakeReviewer {
  return {
    id,
    name: id,
    email: null,
    stoppedEmailFingerprints: [],
    invitedAt: null,
    feedback: [],
    token: `token_${id}`,
    tokenEncrypted: null,
    isActive: true,
    createdAt: new Date("2026-11-01T00:00:00Z"),
    videoId,
    _count: { feedback: 0 },
    ...overrides,
  };
}

// Applies the `videoId` filter of the query, as the database would.
function fakeDb(membership: { id: string } | null, reviewers: FakeReviewer[]) {
  return {
    project: {
      findUnique: vi.fn().mockResolvedValue({
        id: "project_1",
        organizationId: "org_1",
        domain: "example.com",
      }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    reviewer: {
      findMany: vi.fn(({ where }: { where: { videoId?: null } }) =>
        Promise.resolve(
          reviewers.filter((r) =>
            "videoId" in where ? r.videoId === where.videoId : true,
          ),
        ),
      ),
    },
  } as unknown as FakeDb;
}

const input = { projectId: "project_1", userId: "user_1" };

describe("listReviewers", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("refuses a caller who is not a member of the project's organization", async () => {
    await expect(listReviewers(input, fakeDb(null, []))).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
  });

  it("lists Widget Reviewers and leaves out Reviewers of a Share link", async () => {
    const db = fakeDb({ id: "member_1" }, [
      reviewer("widget_reviewer", null),
      reviewer("video_reviewer", "video_1"),
    ]);

    const result = await listReviewers(input, db);

    expect(result.map((r) => r.id)).toEqual(["widget_reviewer"]);
  });

  it("never returns the stored token hash, on its own or in a link", async () => {
    const db = fakeDb({ id: "member_1" }, [reviewer("widget_reviewer", null)]);

    const result = await listReviewers(input, db);

    expect(JSON.stringify(result)).not.toContain("token_widget_reviewer");
  });

  it("shows each Reviewer's address, and none can be given to the import Reviewer", async () => {
    const db = fakeDb({ id: "member_1" }, [
      reviewer("marie", null, { email: "marie@example.com" }),
      reviewer("imported", null, { feedback: [{ id: "feedback_1" }] }),
    ]);

    const result = await listReviewers(input, db);

    expect(result).toEqual([
      expect.objectContaining({
        id: "marie",
        email: "marie@example.com",
        canHoldEmail: true,
      }),
      expect.objectContaining({
        id: "imported",
        email: null,
        canHoldEmail: false,
      }),
    ]);
  });

  it("says whether each link can be copied, without returning it", async () => {
    const { raw, encrypted } = generateReviewerToken();
    const db = fakeDb({ id: "member_1" }, [
      reviewer("rebuildable", null, { tokenEncrypted: encrypted }),
      reviewer("hash_only", null),
      reviewer("undecryptable", null, { tokenEncrypted: "garbage" }),
    ]);

    const result = await listReviewers(input, db);

    expect(result.map((r) => [r.id, r.hasLink])).toEqual([
      ["rebuildable", true],
      ["hash_only", false],
      ["undecryptable", false],
    ]);
    expect(JSON.stringify(result)).not.toContain(raw);
  });

  it("marks a Reviewer whose current address used the Stop link", async () => {
    const stopped = [fingerprintReviewerEmail("marie@example.com")];
    const db = fakeDb({ id: "member_1" }, [
      reviewer("stopped", null, {
        email: "marie@example.com",
        stoppedEmailFingerprints: stopped,
      }),
      reviewer("new_address", null, {
        email: "marie@agency.example",
        stoppedEmailFingerprints: stopped,
      }),
      reviewer("no_address", null, { stoppedEmailFingerprints: stopped }),
    ]);

    const result = await listReviewers(input, db);

    expect(result.map((r) => [r.id, r.emailsStopped])).toEqual([
      ["stopped", true],
      ["new_address", false],
      ["no_address", false],
    ]);
  });

  it("says when each Reviewer was last invited", async () => {
    const invitedAt = new Date("2026-12-14T09:00:00Z");
    const db = fakeDb({ id: "member_1" }, [
      reviewer("invited", null, { email: "a@example.com", invitedAt }),
      reviewer("never", null, { email: "b@example.com" }),
    ]);

    const result = await listReviewers(input, db);

    expect(result.map((r) => [r.id, r.invitedAt])).toEqual([
      ["invited", invitedAt],
      ["never", null],
    ]);
  });
});
