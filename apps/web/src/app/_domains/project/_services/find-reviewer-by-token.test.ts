import crypto from "crypto";
import { describe, expect, it, vi } from "vitest";
import { findReviewerByToken } from "./find-reviewer-by-token";

type FakeDb = NonNullable<Parameters<typeof findReviewerByToken>[2]>;

type Where = { token: { in: string[] }; projectId: string };

function sha256Hex(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

// Matches the stored token against the query, as the database would.
function fakeDb(storedToken: string) {
  const row = { id: "reviewer_1", token: storedToken };
  return {
    reviewer: {
      findFirst: vi.fn(({ where }: { where: Where }) =>
        Promise.resolve(where.token.in.includes(row.token) ? row : null),
      ),
    },
  } as unknown as FakeDb;
}

const RAW = "a".repeat(48);

describe("findReviewerByToken", () => {
  it("finds no Reviewer without a token", async () => {
    const db = fakeDb(sha256Hex(RAW));

    await expect(
      findReviewerByToken(null, "project_1", db),
    ).resolves.toBeNull();
    expect(db.reviewer.findFirst).not.toHaveBeenCalled();
  });

  it("looks among the Reviewers of the Project only, active or not", async () => {
    const db = fakeDb(sha256Hex(RAW));

    await findReviewerByToken(RAW, "project_1", db);

    const where = (
      vi.mocked(db.reviewer.findFirst).mock.calls[0]?.[0] as { where: Where }
    ).where;
    expect(where).toMatchObject({ projectId: "project_1" });
    expect(where).not.toHaveProperty("isActive");
  });

  describe("a token stored as its hash", () => {
    const stored = sha256Hex(RAW);

    it("accepts the raw token", async () => {
      await expect(
        findReviewerByToken(RAW, "project_1", fakeDb(stored)),
      ).resolves.toMatchObject({ id: "reviewer_1" });
    });

    it("refuses the stored value", async () => {
      await expect(
        findReviewerByToken(stored, "project_1", fakeDb(stored)),
      ).resolves.toBeNull();
    });
  });

  describe("a token issued before the stored values were hashed again", () => {
    const linkFromDashboard = sha256Hex(RAW);
    const stored = sha256Hex(linkFromDashboard);

    it("accepts the raw token", async () => {
      await expect(
        findReviewerByToken(RAW, "project_1", fakeDb(stored)),
      ).resolves.toMatchObject({ id: "reviewer_1" });
    });

    it("accepts the hash the dashboard handed out in links", async () => {
      await expect(
        findReviewerByToken(linkFromDashboard, "project_1", fakeDb(stored)),
      ).resolves.toMatchObject({ id: "reviewer_1" });
    });

    it("refuses the stored value", async () => {
      await expect(
        findReviewerByToken(stored, "project_1", fakeDb(stored)),
      ).resolves.toBeNull();
    });
  });
});
