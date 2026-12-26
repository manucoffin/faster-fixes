import { vi } from "vitest";
import { generateReviewerToken } from "../_helpers/reviewer-link";
import type { RequestReviewerInviteDeps } from "./request-reviewer-invite";

export const NOW = new Date("2026-12-15T12:00:00.000Z");
export const HOUR = 60 * 60 * 1000;

export type FakeReviewer = {
  projectId: string;
  createdVia: string;
  isActive: boolean;
  email: string | null;
  stoppedEmailFingerprints: string[];
  token: string;
  tokenEncrypted: string | null;
  linkGeneration: string;
  invitedAt: Date | null;
  invitedLinkGeneration: string | null;
};

/** The ceilings and the background function of an Invite email, every effect collected. */
export function fakeInviteDeps({
  emailCeilingReached = false,
  inviteCeilingReached = false,
} = {}) {
  const units: string[] = [];
  const announcements: string[] = [];
  const inviteCharges: string[] = [];
  const events: { reviewerId: string; invitedByUserId?: string }[] = [];

  const inviteDeps: Omit<RequestReviewerInviteDeps, "db"> = {
    now: () => NOW,
    readEmailCeiling: async () => ({
      allowed: !emailCeilingReached,
      resetsAt: new Date("2027-01-01T00:00:00.000Z"),
    }),
    chargeInviteCeiling: async (organizationId) => {
      if (inviteCeilingReached) {
        return {
          allowed: false,
          limit: 20,
          remaining: 0,
          resetAt: NOW.getTime() + 5 * HOUR,
          retryAfterSeconds: 5 * 3600,
        };
      }
      inviteCharges.push(organizationId);
      return {
        allowed: true,
        limit: 20,
        remaining: 19,
        resetAt: NOW.getTime() + 24 * HOUR,
        retryAfterSeconds: 0,
      };
    },
    recordUnit: async (organizationId) => {
      units.push(organizationId);
    },
    announceCeilingReached: async (organizationId) => {
      announcements.push(organizationId);
    },
    sendEvent: async (data) => {
      events.push(data);
    },
  };

  return { inviteDeps, units, announcements, inviteCharges, events };
}

/**
 * One Reviewer, its Project and the ceilings, with every effect the request
 * can have collected: the stored invite, the units counted and the emails
 * handed to the background function.
 */
export function fakeReviewerWorld<TDb>({
  reviewer: overrides = {},
  membership = { id: "member_1" },
  emailCeilingReached = false,
  inviteCeilingReached = false,
}: {
  reviewer?: Partial<FakeReviewer> | null;
  membership?: { id: string } | null;
  emailCeilingReached?: boolean;
  inviteCeilingReached?: boolean;
} = {}) {
  const reviewer: FakeReviewer | null =
    overrides === null
      ? null
      : {
          projectId: "project_1",
          createdVia: "member",
          isActive: true,
          email: "marie@example.com",
          stoppedEmailFingerprints: [],
          token: "hash_0",
          tokenEncrypted: generateReviewerToken().encrypted,
          linkGeneration: "gen_1",
          invitedAt: null,
          invitedLinkGeneration: null,
          ...overrides,
        };

  const db = {
    project: {
      findUnique: vi.fn().mockResolvedValue({
        id: "project_1",
        organizationId: "org_1",
        domain: "example.com",
      }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    reviewer: {
      findUnique: vi.fn(async () => (reviewer ? { ...reviewer } : null)),
      update: vi.fn(async ({ data }: { data: Partial<FakeReviewer> }) => {
        if (reviewer) Object.assign(reviewer, data);
        return { id: "reviewer_1" };
      }),
      // Applies the claim's condition, or the release's, as the database would.
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { invitedAt?: unknown; invitedLinkGeneration?: unknown };
          data: {
            invitedAt: Date | null;
            invitedLinkGeneration: string | null;
          };
        }) => {
          if (!reviewer) return { count: 0 };
          if (where.invitedAt instanceof Date) {
            const held =
              reviewer.invitedAt?.getTime() === where.invitedAt.getTime() &&
              reviewer.invitedLinkGeneration === where.invitedLinkGeneration;
            if (!held) return { count: 0 };
            Object.assign(reviewer, data);
            return { count: 1 };
          }
          const cutoff = NOW.getTime() - 24 * HOUR;
          const free =
            reviewer.invitedAt === null ||
            reviewer.invitedAt.getTime() <= cutoff ||
            reviewer.invitedLinkGeneration !== reviewer.linkGeneration;
          if (!free) return { count: 0 };
          Object.assign(reviewer, data);
          return { count: 1 };
        },
      ),
    },
  };

  return {
    reviewer,
    db: db as typeof db & TDb,
    ...fakeInviteDeps({ emailCeilingReached, inviteCeilingReached }),
  };
}
