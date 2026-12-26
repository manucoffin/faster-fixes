import { vi } from "vitest";

export type StoredReviewer = {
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

/** The Reviewer `reviewer_1`, active, with no address unless overridden. */
export function storedReviewer(
  overrides: Partial<StoredReviewer> = {},
): StoredReviewer {
  return {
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
    ...overrides,
  };
}

/** A Reviewer table of one row, or none, written in place. */
export function fakeReviewerDb<TDb>(row: StoredReviewer | null) {
  const db = {
    reviewer: {
      findUnique: vi.fn(async () => row && { ...row }),
      update: vi.fn(async ({ data }: { data: Partial<StoredReviewer> }) =>
        Object.assign(row ?? {}, data),
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<StoredReviewer>;
        }) => {
          if (where.id !== row?.id) return { count: 0 };
          Object.assign(row, data);
          return { count: 1 };
        },
      ),
    },
  };
  return db as typeof db & TDb;
}
