/**
 * Shared rows and database defaults for the Feedback link route tests.
 *
 * Test-only module: nothing under `src/` imports it at runtime.
 */

import { signFeedbackLink } from "@/app/_domains/feedback/_helpers/feedback-link";
import { rateLimitRow } from "@/server/rate-limit/rate-limit-test-doubles";
import type { Mock } from "vitest";

export type Row = Record<string, unknown>;

export const FEEDBACK_ID = "feedback_1";
export const REVIEWER_ID = "reviewer_1";
export const PROJECT_ID = "project_1";
export const LINK_GENERATION = "generation_1";

export function validSecret(
  overrides: { feedbackId?: string; linkGeneration?: string } = {},
) {
  return signFeedbackLink({
    feedbackId: FEEDBACK_ID,
    reviewerId: REVIEWER_ID,
    linkGeneration: LINK_GENERATION,
    ...overrides,
  });
}

/** An active Reviewer who gave no address. */
export function storedReviewer(overrides: Row = {}): Row {
  return {
    id: REVIEWER_ID,
    isActive: true,
    linkGeneration: LINK_GENERATION,
    token: "token_hash",
    invitedAt: null,
    email: null,
    pendingEmail: null,
    pendingEmailRequestedAt: null,
    emailConfirmedAt: null,
    stoppedEmailFingerprints: [],
    ...overrides,
  };
}

export function storedFeedback(overrides: Row = {}): Row {
  return {
    id: FEEDBACK_ID,
    projectId: PROJECT_ID,
    videoId: null,
    origin: "widget",
    status: "new",
    description: "The button is hidden on mobile.",
    pageUrl: "https://client.example/pricing",
    screenshot: null,
    attachments: [],
    comments: [],
    reviewerId: REVIEWER_ID,
    reviewer: storedReviewer(),
    project: {
      organizationId: "organization_1",
      domain: "client.example",
      notifyReviewerOnReply: true,
      notifyReviewerOnResolved: false,
      organization: { name: "Acme Studio" },
    },
    ...overrides,
  };
}

type FeedbackLinkPrisma = {
  feedback: { findUnique: Mock };
  reviewer: { findUnique?: Mock; update?: Mock; updateMany?: Mock };
  $queryRaw: Mock;
};

/**
 * Every Feedback belongs to `reviewer`, the writes land on that object, and
 * the limiter has room left. A test declares only the methods its route calls.
 */
export function resetFeedbackLinkDoubles(
  prisma: FeedbackLinkPrisma,
  reviewer: Row,
) {
  prisma.feedback.findUnique.mockImplementation(
    async ({ where, select }: { where: Row; select: Row }) => {
      const row = storedFeedback({ id: where.id, reviewer });
      return Object.fromEntries(
        Object.keys(select).map((key) => [key, row[key]]),
      );
    },
  );
  prisma.reviewer.findUnique?.mockImplementation(async () => ({
    ...reviewer,
  }));
  prisma.reviewer.update?.mockImplementation(async ({ data }: { data: Row }) =>
    Object.assign(reviewer, data),
  );
  prisma.reviewer.updateMany?.mockImplementation(
    async ({ data }: { data: Row }) => {
      Object.assign(reviewer, data);
      return { count: 1 };
    },
  );
  prisma.$queryRaw.mockResolvedValue(rateLimitRow(1));
}

/** The limiter rows the route charged, by key. */
export function chargedKeys(queryRaw: Mock) {
  return queryRaw.mock.calls.map((call: unknown[]) => call[2] as string);
}
