import { withEmailConfirmation } from "@/app/_domains/project";
import { NotFoundError } from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { confirmReviewerEmail } from "./confirm-reviewer-email";
import { requestReviewerEmailConfirmation } from "./request-reviewer-email-confirmation";
import { resendReviewerEmailConfirmation } from "./resend-reviewer-email-confirmation";

type FakeDb = NonNullable<
  NonNullable<Parameters<typeof resendReviewerEmailConfirmation>[1]>["db"]
>;

type StoredReviewer = {
  id: string;
  email: string | null;
  pendingEmail: string | null;
  pendingEmailRequestedAt: Date | null;
  emailConfirmedAt: Date | null;
  stoppedEmailFingerprints: string[];
};

const DAY = 24 * 3_600_000;
const FIRST_REQUEST = new Date("2026-12-10T10:00:00Z");

// One Reviewer row, read and written as the database would, a clock the test
// moves, and the events the services request.
function fakeWorld(initial: Partial<StoredReviewer> | null = {}) {
  const row: StoredReviewer | null =
    initial === null
      ? null
      : {
          id: "reviewer_1",
          email: null,
          pendingEmail: "marie@example.com",
          pendingEmailRequestedAt: FIRST_REQUEST,
          emailConfirmedAt: null,
          stoppedEmailFingerprints: [],
          ...initial,
        };
  const db = {
    reviewer: {
      findUnique: vi.fn(() => Promise.resolve(row && { ...row })),
      update: vi.fn(({ data }: { data: Partial<StoredReviewer> }) => {
        Object.assign(row!, data);
        return Promise.resolve(row);
      }),
      updateMany: vi.fn(({ data }: { data: Partial<StoredReviewer> }) => {
        Object.assign(row!, data);
        return Promise.resolve({ count: 1 });
      }),
    },
  } as unknown as FakeDb;
  const events: unknown[] = [];
  let now = FIRST_REQUEST;
  const deps = {
    db,
    now: () => now,
    sendEvent: async (data: unknown) => {
      events.push(data);
    },
  };

  return {
    reviewer: () => row,
    events,
    at: (date: Date) => {
      now = date;
    },
    /** The confirmation secret an email sent now carries. */
    emailedSecret: () =>
      new URL(
        withEmailConfirmation("https://app.test/p", {
          reviewerId: "reviewer_1",
          pendingEmail: row!.pendingEmail!,
        }),
      ).searchParams.get("confirm")!,
    sendAgain: () =>
      resendReviewerEmailConfirmation(
        { reviewerId: "reviewer_1", feedbackId: "feedback_1" },
        deps,
      ),
    ask: (email: string) =>
      requestReviewerEmailConfirmation(
        { reviewerId: "reviewer_1", feedbackId: "feedback_1", email },
        deps,
      ),
    confirm: (secret: string) =>
      confirmReviewerEmail({ reviewerId: "reviewer_1", secret }, deps),
  };
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("resendReviewerEmailConfirmation", () => {
  it("sends the email again for the address awaiting and restarts its 7 days", async () => {
    const world = fakeWorld();
    const later = new Date(FIRST_REQUEST.getTime() + 2 * DAY);
    world.at(later);

    const result = await world.sendAgain();

    expect(result).toEqual({ requested: true });
    expect(world.reviewer()).toMatchObject({
      pendingEmail: "marie@example.com",
      pendingEmailRequestedAt: later,
    });
    expect(world.events).toEqual([
      { reviewerId: "reviewer_1", feedbackId: "feedback_1" },
    ]);
  });

  it("keeps the link of the earlier email working", async () => {
    const world = fakeWorld();
    const earlierLink = world.emailedSecret();
    world.at(new Date(FIRST_REQUEST.getTime() + DAY));
    await world.sendAgain();

    const result = await world.confirm(earlierLink);

    expect(result).toEqual({ confirmed: true, email: "marie@example.com" });
  });

  it("keeps an earlier link working past the first 7 days once sent again", async () => {
    const world = fakeWorld();
    const earlierLink = world.emailedSecret();
    world.at(new Date(FIRST_REQUEST.getTime() + 6 * DAY));
    await world.sendAgain();
    world.at(new Date(FIRST_REQUEST.getTime() + 8 * DAY));

    const result = await world.confirm(earlierLink);

    expect(result.confirmed).toBe(true);
  });

  it("sends nothing when no address awaits any more", async () => {
    const world = fakeWorld({
      pendingEmail: null,
      pendingEmailRequestedAt: null,
    });

    const result = await world.sendAgain();

    expect(result).toEqual({ requested: false });
    expect(world.reviewer()?.pendingEmailRequestedAt).toBeNull();
    expect(world.events).toEqual([]);
  });

  it("refuses a Reviewer deleted since the link was checked", async () => {
    const world = fakeWorld(null);

    await expect(world.sendAgain()).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("Use another address", () => {
  it("replaces the address awaiting, and the link sent to the first one no longer confirms", async () => {
    const world = fakeWorld();
    const firstLink = world.emailedSecret();

    await world.ask("marie.pro@example.com");

    expect(world.reviewer()?.pendingEmail).toBe("marie.pro@example.com");
    expect(await world.confirm(firstLink)).toEqual({ confirmed: false });
    expect(world.reviewer()?.email).toBeNull();
  });
});

describe("Change address", () => {
  it("keeps the confirmed address live until the new one is confirmed, then replaces it", async () => {
    const world = fakeWorld({
      email: "marie@example.com",
      emailConfirmedAt: new Date("2026-12-01T10:00:00Z"),
      pendingEmail: null,
      pendingEmailRequestedAt: null,
    });

    await world.ask("marie.pro@example.com");

    expect(world.reviewer()).toMatchObject({
      email: "marie@example.com",
      pendingEmail: "marie.pro@example.com",
    });

    const result = await world.confirm(world.emailedSecret());

    expect(result).toEqual({ confirmed: true, email: "marie.pro@example.com" });
    expect(world.reviewer()).toMatchObject({
      email: "marie.pro@example.com",
      pendingEmail: null,
      emailConfirmedAt: FIRST_REQUEST,
    });
  });
});
