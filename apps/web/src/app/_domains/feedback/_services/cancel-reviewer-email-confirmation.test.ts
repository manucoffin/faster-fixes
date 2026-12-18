import { withEmailConfirmation } from "@/app/_domains/project";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cancelReviewerEmailConfirmation } from "./cancel-reviewer-email-confirmation";
import { confirmReviewerEmail } from "./confirm-reviewer-email";

type FakeDb = NonNullable<
  NonNullable<Parameters<typeof cancelReviewerEmailConfirmation>[1]>["db"]
>;

type StoredReviewer = {
  id: string;
  email: string | null;
  pendingEmail: string | null;
  pendingEmailRequestedAt: Date | null;
  emailConfirmedAt: Date | null;
  stoppedEmailFingerprints: string[];
};

const NOW = new Date("2026-12-18T10:00:00Z");
const CONFIRMED_AT = new Date("2026-12-01T10:00:00Z");

// A Reviewer in the Changed state: a confirmed address, another awaiting.
function fakeWorld() {
  const row: StoredReviewer = {
    id: "reviewer_1",
    email: "marie@example.com",
    pendingEmail: "marie.pro@example.com",
    pendingEmailRequestedAt: new Date(NOW.getTime() - 3_600_000),
    emailConfirmedAt: CONFIRMED_AT,
    stoppedEmailFingerprints: [],
  };
  const apply = ({
    where,
    data,
  }: {
    where: { id: string };
    data: Partial<StoredReviewer>;
  }) => {
    if (where.id === row.id) Object.assign(row, data);
  };
  const db = {
    reviewer: {
      findUnique: vi.fn(() => Promise.resolve({ ...row })),
      update: vi.fn((args: Parameters<typeof apply>[0]) => {
        apply(args);
        return Promise.resolve(row);
      }),
      updateMany: vi.fn((args: Parameters<typeof apply>[0]) => {
        apply(args);
        return Promise.resolve({ count: 1 });
      }),
    },
  } as unknown as FakeDb;
  const link = new URL(
    withEmailConfirmation("https://app.test/p", {
      reviewerId: "reviewer_1",
      pendingEmail: "marie.pro@example.com",
    }),
  ).searchParams.get("confirm")!;

  return {
    reviewer: () => row,
    link,
    cancel: () =>
      cancelReviewerEmailConfirmation({ reviewerId: "reviewer_1" }, { db }),
    confirm: (secret: string) =>
      confirmReviewerEmail(
        { reviewerId: "reviewer_1", secret },
        { db, now: () => NOW },
      ),
  };
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("cancelReviewerEmailConfirmation", () => {
  it("empties the address awaiting and leaves the address and its confirmed time alone", async () => {
    const world = fakeWorld();

    await world.cancel();

    expect(world.reviewer()).toMatchObject({
      email: "marie@example.com",
      emailConfirmedAt: CONFIRMED_AT,
      pendingEmail: null,
      pendingEmailRequestedAt: null,
    });
  });

  it("kills the link sent to the cancelled address", async () => {
    const world = fakeWorld();

    await world.cancel();

    expect(await world.confirm(world.link)).toEqual({ confirmed: false });
    expect(world.reviewer().email).toBe("marie@example.com");
  });
});
