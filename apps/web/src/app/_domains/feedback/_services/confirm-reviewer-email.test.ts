import {
  canEmailReviewer,
  fingerprintReviewerEmail,
  getConfirmableEmail,
  withEmailConfirmation,
} from "@/app/_domains/project";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { confirmReviewerEmail } from "./confirm-reviewer-email";
import { findReviewerEmailConfirmation } from "./find-reviewer-email-confirmation";
import { requestReviewerEmailConfirmation } from "./request-reviewer-email-confirmation";

type FakeDb = NonNullable<
  NonNullable<Parameters<typeof confirmReviewerEmail>[1]>["db"]
>;

type StoredReviewer = {
  id: string;
  isActive: boolean;
  email: string | null;
  pendingEmail: string | null;
  pendingEmailRequestedAt: Date | null;
  emailConfirmedAt: Date | null;
  stoppedEmailFingerprints: string[];
  token: string;
  linkGeneration: string;
  invitedAt: Date | null;
};

const REQUESTED_AT = new Date("2026-12-18T10:00:00Z");
const DAY = 24 * 3_600_000;

// One Reviewer, read and written as the database would. `takenEmails` are
// the live addresses of other Widget Reviewers of the Project: writing one
// breaks the unique pair.
function fakeWorld(
  initial: Partial<StoredReviewer> = {},
  {
    takenEmails = [] as string[],
    /** A write of someone else, landing just before the confirmation's own. */
    beforeConfirmWrite = undefined as
      | ((row: StoredReviewer) => void)
      | undefined,
  } = {},
) {
  const row: StoredReviewer = {
    id: "reviewer_1",
    isActive: true,
    email: null,
    pendingEmail: null,
    pendingEmailRequestedAt: null,
    emailConfirmedAt: null,
    stoppedEmailFingerprints: [],
    token: "token_hash",
    linkGeneration: "generation_1",
    invitedAt: null,
    ...initial,
  };
  const writes: unknown[] = [];
  const db = {
    reviewer: {
      findUnique: vi.fn(() => Promise.resolve({ ...row })),
      update: vi.fn(({ data }: { data: Partial<StoredReviewer> }) => {
        if (data.email && takenEmails.includes(data.email)) {
          return Promise.reject(
            Object.assign(new Error("Unique constraint"), { code: "P2002" }),
          );
        }
        writes.push(data);
        Object.assign(row, data);
        return Promise.resolve(row);
      }),
      updateMany: vi.fn(
        ({
          where,
          data,
        }: {
          where: Partial<StoredReviewer>;
          data: Partial<StoredReviewer>;
        }) => {
          beforeConfirmWrite?.(row);
          if (where.id !== row.id || where.pendingEmail !== row.pendingEmail) {
            return Promise.resolve({ count: 0 });
          }
          if (data.email && takenEmails.includes(data.email)) {
            return Promise.reject(
              Object.assign(new Error("Unique constraint"), { code: "P2002" }),
            );
          }
          writes.push(data);
          Object.assign(row, data);
          return Promise.resolve({ count: 1 });
        },
      ),
    },
  } as unknown as FakeDb;
  let clock = REQUESTED_AT;

  return {
    reviewer: () => row,
    writes,
    advance: (ms: number) => {
      clock = new Date(clock.getTime() + ms);
    },
    ask: (email: string) =>
      requestReviewerEmailConfirmation(
        { reviewerId: "reviewer_1", feedbackId: "feedback_1", email },
        { db, now: () => clock, sendEvent: async () => undefined },
      ),
    /** The secret of the email sent for the address awaiting now. */
    emailedSecret: () =>
      new URL(
        withEmailConfirmation("https://app.test/feedback/f/s", {
          reviewerId: row.id,
          pendingEmail: row.pendingEmail!,
        }),
      ).searchParams.get("confirm")!,
    open: (secret: string) =>
      findReviewerEmailConfirmation(
        { reviewerId: "reviewer_1", secret },
        { db, now: () => clock },
      ),
    confirm: (secret: string) =>
      confirmReviewerEmail(
        { reviewerId: "reviewer_1", secret },
        { db, now: () => clock },
      ),
  };
}

describe("confirming a Reviewer's own address", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("opening the link shows the address and changes nothing", async () => {
    const world = fakeWorld();
    await world.ask("marie@example.com");
    const secret = world.emailedSecret();
    const writesBefore = world.writes.length;

    expect(await world.open(secret)).toEqual({ email: "marie@example.com" });
    expect(world.writes).toHaveLength(writesBefore);
    expect(world.reviewer().email).toBeNull();
  });

  it("makes the awaiting address the Reviewer's address, and the Reviewer receives emails", async () => {
    const world = fakeWorld();
    await world.ask("marie@example.com");
    const secret = world.emailedSecret();
    world.advance(DAY);

    const result = await world.confirm(secret);

    expect(result).toEqual({ confirmed: true, email: "marie@example.com" });
    expect(world.reviewer()).toMatchObject({
      email: "marie@example.com",
      emailConfirmedAt: new Date(REQUESTED_AT.getTime() + DAY),
      pendingEmail: null,
      pendingEmailRequestedAt: null,
      token: "token_hash",
      linkGeneration: "generation_1",
      invitedAt: null,
    });
    expect(canEmailReviewer(world.reviewer())).toBe(true);
  });

  it("keeps working for the link of an earlier email for the same address", async () => {
    const world = fakeWorld();
    await world.ask("marie@example.com");
    const firstSecret = world.emailedSecret();
    world.advance(6 * DAY);
    await world.ask("marie@example.com");
    world.advance(3 * DAY);

    expect(await world.confirm(firstSecret)).toMatchObject({
      confirmed: true,
    });
  });

  it("refuses a link for an address that was replaced", async () => {
    const world = fakeWorld();
    await world.ask("marie@example.com");
    const firstSecret = world.emailedSecret();
    await world.ask("marie.dupont@example.com");

    expect(await world.open(firstSecret)).toBeNull();
    expect(await world.confirm(firstSecret)).toEqual({ confirmed: false });
    expect(world.reviewer().email).toBeNull();
    expect(world.reviewer().pendingEmail).toBe("marie.dupont@example.com");
  });

  it("refuses a link 7 days after the last request", async () => {
    const world = fakeWorld();
    await world.ask("marie@example.com");
    const secret = world.emailedSecret();
    world.advance(7 * DAY);

    expect(await world.open(secret)).toBeNull();
    expect(await world.confirm(secret)).toEqual({ confirmed: false });
    expect(world.reviewer().email).toBeNull();
  });

  it("refuses a malformed secret and a secret when nothing is awaiting", async () => {
    const world = fakeWorld();
    await world.ask("marie@example.com");

    expect(await world.confirm("not-a-secret")).toEqual({ confirmed: false });

    const secret = world.emailedSecret();
    await world.confirm(secret);
    expect(await world.confirm(secret)).toEqual({ confirmed: false });
  });

  it("refuses a link whose address another Widget Reviewer took meanwhile", async () => {
    const world = fakeWorld({}, { takenEmails: ["marie@example.com"] });
    await world.ask("marie@example.com");

    expect(await world.confirm(world.emailedSecret())).toEqual({
      confirmed: false,
    });
    expect(world.reviewer().email).toBeNull();
  });

  it("leaves the address a Member typed while the link was being confirmed", async () => {
    const world = fakeWorld(
      {},
      {
        beforeConfirmWrite: (row) =>
          Object.assign(row, {
            email: "typed@example.com",
            emailConfirmedAt: null,
            pendingEmail: null,
            pendingEmailRequestedAt: null,
          }),
      },
    );
    await world.ask("marie@example.com");

    expect(await world.confirm(world.emailedSecret())).toEqual({
      confirmed: false,
    });
    expect(world.reviewer()).toMatchObject({
      email: "typed@example.com",
      emailConfirmedAt: null,
    });
  });

  it("erases the stop recorded for the confirmed address, and only that one", async () => {
    const other = fingerprintReviewerEmail("old@example.com");
    const world = fakeWorld({
      stoppedEmailFingerprints: [
        fingerprintReviewerEmail("marie@example.com"),
        other,
      ],
    });
    await world.ask("marie@example.com");

    await world.confirm(world.emailedSecret());

    expect(world.reviewer().stoppedEmailFingerprints).toEqual([other]);
    expect(canEmailReviewer(world.reviewer())).toBe(true);
  });

  it("marks the address as confirmed by the Reviewer, replacing one a Member typed", async () => {
    const world = fakeWorld({ email: "typed@example.com" });
    await world.ask("marie@example.com");
    const secret = world.emailedSecret();

    // Until then, the address a Member typed stays the live one.
    expect(world.reviewer().email).toBe("typed@example.com");

    await world.confirm(secret);

    expect(world.reviewer().email).toBe("marie@example.com");
    expect(world.reviewer().emailConfirmedAt).not.toBeNull();
  });
});

describe("getConfirmableEmail", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("works up to just before 7 days", () => {
    const reviewer = {
      id: "reviewer_1",
      pendingEmail: "marie@example.com",
      pendingEmailRequestedAt: REQUESTED_AT,
    };
    const secret = new URL(
      withEmailConfirmation("https://app.test/p", {
        reviewerId: "reviewer_1",
        pendingEmail: "marie@example.com",
      }),
    ).searchParams.get("confirm")!;

    expect(
      getConfirmableEmail(
        secret,
        reviewer,
        new Date(REQUESTED_AT.getTime() + 7 * DAY - 1),
      ),
    ).toBe("marie@example.com");
    expect(
      getConfirmableEmail(
        secret,
        reviewer,
        new Date(REQUESTED_AT.getTime() + 7 * DAY),
      ),
    ).toBeNull();
  });
});
