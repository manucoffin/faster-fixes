import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  areReviewerEmailsStopped,
  canEmailReviewer,
  signStopLink,
} from "../_helpers/stop-link";
import { stopReviewerEmails } from "./stop-reviewer-emails";

type FakeDb = NonNullable<Parameters<typeof stopReviewerEmails>[1]>;

type StoredReviewer = {
  id: string;
  isActive: boolean;
  email: string | null;
  stoppedEmailFingerprints: string[];
};

// One table of Reviewers, read and written as the database would.
function fakeWorld(initial: StoredReviewer[]) {
  const rows = new Map(initial.map((r) => [r.id, { ...r }]));
  const db = {
    reviewer: {
      findUnique: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(rows.get(where.id) ?? null),
      ),
      update: vi.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: { stoppedEmailFingerprints: { push: string } };
        }) => {
          const row = rows.get(where.id)!;
          const { stoppedEmailFingerprints, ...fields } = data;
          Object.assign(row, fields, {
            stoppedEmailFingerprints: [
              ...row.stoppedEmailFingerprints,
              stoppedEmailFingerprints.push,
            ],
          });
          return Promise.resolve(row);
        },
      ),
    },
  };
  return {
    db: db as unknown as FakeDb,
    reviewer: (id: string) => rows.get(id)!,
    setEmail: (id: string, email: string | null) => {
      rows.get(id)!.email = email;
    },
  };
}

const REVIEWER = {
  id: "reviewer_1",
  isActive: true,
  email: "client@example.com",
  stoppedEmailFingerprints: [],
};

async function stop(world: ReturnType<typeof fakeWorld>, id = REVIEWER.id) {
  await stopReviewerEmails(
    { reviewerId: id, secret: signStopLink(id) },
    world.db,
  );
}

describe("stopReviewerEmails", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("stops the emails to the Reviewer the Stop link names", async () => {
    const world = fakeWorld([REVIEWER]);

    await stop(world);

    expect(areReviewerEmailsStopped(world.reviewer(REVIEWER.id))).toBe(true);
    expect(canEmailReviewer(world.reviewer(REVIEWER.id))).toBe(false);
  });

  it("records a fingerprint and keeps the address on the Reviewer", async () => {
    const world = fakeWorld([REVIEWER]);

    await stop(world);

    const stored = world.reviewer(REVIEWER.id);
    expect(stored.email).toBe("client@example.com");
    expect(stored.stoppedEmailFingerprints).toHaveLength(1);
    expect(stored.stoppedEmailFingerprints[0]).not.toContain("client");
  });

  it("keeps the same address stopped when it is removed then set again, in any case", async () => {
    const world = fakeWorld([REVIEWER]);
    await stop(world);

    world.setEmail(REVIEWER.id, null);
    expect(areReviewerEmailsStopped(world.reviewer(REVIEWER.id))).toBe(false);
    world.setEmail(REVIEWER.id, "Client@Example.com");

    expect(canEmailReviewer(world.reviewer(REVIEWER.id))).toBe(false);
  });

  it("lets a different address receive emails", async () => {
    const world = fakeWorld([REVIEWER]);
    await stop(world);

    world.setEmail(REVIEWER.id, "someone-else@example.com");

    expect(canEmailReviewer(world.reviewer(REVIEWER.id))).toBe(true);
  });

  it("stops only the Reviewer the link names", async () => {
    const other = { ...REVIEWER, id: "reviewer_2" };
    const world = fakeWorld([REVIEWER, other]);

    await stop(world);

    expect(canEmailReviewer(world.reviewer("reviewer_2"))).toBe(true);
  });

  it("records a second stop of the same address once", async () => {
    const world = fakeWorld([REVIEWER]);

    await stop(world);
    await stop(world);

    expect(world.reviewer(REVIEWER.id).stoppedEmailFingerprints).toHaveLength(
      1,
    );
  });

  it("changes nothing for a secret that does not match", async () => {
    const world = fakeWorld([REVIEWER]);

    await stopReviewerEmails(
      { reviewerId: REVIEWER.id, secret: signStopLink("reviewer_2") },
      world.db,
    );
    await stopReviewerEmails(
      { reviewerId: REVIEWER.id, secret: "not-a-secret" },
      world.db,
    );

    expect(canEmailReviewer(world.reviewer(REVIEWER.id))).toBe(true);
    expect(world.db.reviewer.findUnique).not.toHaveBeenCalled();
  });

  it("changes nothing for a deleted Reviewer or one with no address", async () => {
    const world = fakeWorld([{ ...REVIEWER, email: null }]);

    await expect(stop(world, "reviewer_gone")).resolves.toBeUndefined();
    await stop(world);

    expect(world.db.reviewer.update).not.toHaveBeenCalled();
  });

  it("does not let a deactivated Reviewer be emailed, stopped or not", () => {
    expect(canEmailReviewer({ ...REVIEWER, isActive: false })).toBe(false);
    expect(canEmailReviewer({ ...REVIEWER, email: null })).toBe(false);
    expect(canEmailReviewer(REVIEWER)).toBe(true);
  });
});
