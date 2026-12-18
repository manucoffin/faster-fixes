import {
  canEmailReviewer,
  fingerprintReviewerEmail,
} from "@/app/_domains/project";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildReviewerEmailCard } from "../_helpers/reviewer-email-card";
import { resumeReviewerEmails } from "./resume-reviewer-emails";

type FakeDb = NonNullable<
  NonNullable<Parameters<typeof resumeReviewerEmails>[1]>["db"]
>;

type StoredReviewer = {
  id: string;
  isActive: boolean;
  email: string | null;
  pendingEmail: string | null;
  emailConfirmedAt: Date | null;
  stoppedEmailFingerprints: string[];
};

function fakeWorld(initial: Partial<StoredReviewer> = {}) {
  const row: StoredReviewer = {
    id: "reviewer_1",
    isActive: true,
    email: "marie@example.com",
    pendingEmail: null,
    emailConfirmedAt: new Date("2026-12-01T10:00:00Z"),
    stoppedEmailFingerprints: [],
    ...initial,
  };
  const db = {
    reviewer: {
      findUnique: vi.fn(() => Promise.resolve({ ...row })),
      update: vi.fn(({ data }: { data: Partial<StoredReviewer> }) => {
        Object.assign(row, data);
        return Promise.resolve(row);
      }),
    },
  } as unknown as FakeDb;

  return {
    db,
    reviewer: () => row,
    resume: () => resumeReviewerEmails({ reviewerId: "reviewer_1" }, { db }),
  };
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("resumeReviewerEmails", () => {
  it("erases the stop of the current address, and the Reviewer receives emails again", async () => {
    const world = fakeWorld({
      stoppedEmailFingerprints: [fingerprintReviewerEmail("marie@example.com")],
    });
    expect(canEmailReviewer(world.reviewer())).toBe(false);

    await world.resume();

    expect(world.reviewer().stoppedEmailFingerprints).toEqual([]);
    expect(world.reviewer().email).toBe("marie@example.com");
    expect(canEmailReviewer(world.reviewer())).toBe(true);
    expect(
      buildReviewerEmailCard({
        reviewer: world.reviewer(),
        project: {
          notifyReviewerOnReply: true,
          notifyReviewerOnResolved: false,
        },
      }).state,
    ).toBe("confirmed");
  });

  it("keeps the stops of other addresses", async () => {
    const other = fingerprintReviewerEmail("old@example.com");
    const world = fakeWorld({
      stoppedEmailFingerprints: [
        other,
        fingerprintReviewerEmail("marie@example.com"),
      ],
    });

    await world.resume();

    expect(world.reviewer().stoppedEmailFingerprints).toEqual([other]);
  });

  it("writes nothing when the current address is not stopped", async () => {
    const world = fakeWorld({
      stoppedEmailFingerprints: [fingerprintReviewerEmail("old@example.com")],
    });

    await world.resume();

    expect(world.db.reviewer.update).not.toHaveBeenCalled();
  });

  it("writes nothing for a Reviewer with no address", async () => {
    const world = fakeWorld({ email: null, emailConfirmedAt: null });

    await world.resume();

    expect(world.db.reviewer.update).not.toHaveBeenCalled();
  });
});
