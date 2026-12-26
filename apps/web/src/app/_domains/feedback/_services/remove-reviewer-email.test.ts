import {
  canEmailReviewer,
  fingerprintReviewerEmail,
  withEmailConfirmation,
} from "@/app/_domains/project";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildReviewerEmailCard } from "../_helpers/reviewer-email-card";
import { confirmReviewerEmail } from "./confirm-reviewer-email";
import { removeReviewerEmail } from "./remove-reviewer-email";
import {
  fakeReviewerDb,
  type StoredReviewer,
  storedReviewer,
} from "./_reviewer-email-test-doubles";

type FakeDb = NonNullable<
  NonNullable<Parameters<typeof removeReviewerEmail>[1]>["db"]
>;

const NOW = new Date("2026-12-18T10:00:00Z");
const CONFIRMED_AT = new Date("2026-12-01T10:00:00Z");

function fakeWorld(initial: Partial<StoredReviewer> = {}) {
  const row = storedReviewer({
    email: "marie@example.com",
    emailConfirmedAt: CONFIRMED_AT,
    ...initial,
  });
  const db = fakeReviewerDb<FakeDb>(row);

  return {
    reviewer: () => row,
    remove: () => removeReviewerEmail({ reviewerId: "reviewer_1" }, { db }),
    /** The Reviewer types an address on the card and opens its link. */
    confirmAgain: (email: string) => {
      Object.assign(row, {
        pendingEmail: email,
        pendingEmailRequestedAt: new Date(NOW.getTime() - 3_600_000),
      });
      const secret = new URL(
        withEmailConfirmation("https://app.test/p", {
          reviewerId: "reviewer_1",
          pendingEmail: email,
        }),
      ).searchParams.get("confirm")!;
      return confirmReviewerEmail(
        { reviewerId: "reviewer_1", secret },
        { db, now: () => NOW },
      );
    },
    card: () =>
      buildReviewerEmailCard({
        reviewer: row,
        project: {
          notifyReviewerOnReply: true,
          notifyReviewerOnResolved: true,
        },
      }),
  };
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("removeReviewerEmail", () => {
  it("empties the address, its confirmed time and the address awaiting", async () => {
    const world = fakeWorld({
      pendingEmail: "marie.pro@example.com",
      pendingEmailRequestedAt: NOW,
    });

    await world.remove();

    expect(world.reviewer()).toMatchObject({
      email: null,
      emailConfirmedAt: null,
      pendingEmail: null,
      pendingEmailRequestedAt: null,
    });
    expect(canEmailReviewer(world.reviewer())).toBe(false);
    expect(world.card().state).toBe("asked");
  });

  it("keeps the stopped fingerprints", async () => {
    const stopped = fingerprintReviewerEmail("marie@example.com");
    const world = fakeWorld({ stoppedEmailFingerprints: [stopped] });

    await world.remove();

    expect(world.reviewer().stoppedEmailFingerprints).toEqual([stopped]);
  });

  it("lets an address that used the Stop link receive again once the Reviewer confirms it", async () => {
    const world = fakeWorld({
      stoppedEmailFingerprints: [fingerprintReviewerEmail("marie@example.com")],
    });
    await world.remove();

    expect(await world.confirmAgain("marie@example.com")).toEqual({
      confirmed: true,
      email: "marie@example.com",
    });
    expect(canEmailReviewer(world.reviewer())).toBe(true);
    expect(world.card().state).toBe("confirmed");
  });

  it("leaves an address that used the Stop link stopped when a Member sets it again", async () => {
    const world = fakeWorld({
      stoppedEmailFingerprints: [fingerprintReviewerEmail("marie@example.com")],
    });
    await world.remove();

    // What a Member's edit writes: the address, unconfirmed by the Reviewer.
    Object.assign(world.reviewer(), {
      email: "marie@example.com",
      emailConfirmedAt: null,
    });

    expect(canEmailReviewer(world.reviewer())).toBe(false);
    expect(world.card()).toMatchObject({
      state: "stopped",
      addedByOrganization: true,
    });
  });
});
