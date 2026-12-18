/**
 * Contract tests for `POST /api/v1/review/:secret/email/resend`, "Send again"
 * on the "Replies by email" card of the Share link page.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  countRateLimits,
  inngestSendDouble,
  PROJECT_ID,
  resetReviewApiDoubles,
  REVIEWER_ID,
  reviewApiTables,
  reviewerRow,
  reviewRequest,
  reviewRouteParams,
  reviewUrl,
} from "../../../_helpers/review-api-test-doubles";

vi.mock("@workspace/db", async () => {
  const { reviewApiPrisma } =
    await import("../../../_helpers/review-api-test-doubles");
  return { prisma: reviewApiPrisma };
});

vi.mock("@/server/inngest", async () => {
  const { inngestSendDouble } =
    await import("../../../_helpers/review-api-test-doubles");
  return { inngest: { send: inngestSendDouble } };
});

const { POST } = await import("./route");

const REVIEWER_COUNTER = `v1:reviewer-email-confirmation:${REVIEWER_ID}`;
const PROJECT_COUNTER = `v1:reviewer-email-confirmation:project:${PROJECT_ID}`;
const REQUESTED_AT = new Date("2026-12-01T00:00:00.000Z");

function sendAgain(reviewerSecret?: string | null) {
  return POST(
    reviewRequest(reviewUrl("/email/resend"), {
      method: "POST",
      reviewerSecret,
    }),
    reviewRouteParams(),
  );
}

function storedReviewer() {
  return reviewApiTables.reviewers.find((row) => row.id === REVIEWER_ID);
}

describe("POST /api/v1/review/:secret/email/resend", () => {
  beforeEach(() => {
    resetReviewApiDoubles();
    reviewApiTables.reviewers = [
      reviewerRow({
        pendingEmail: "jane@client.example",
        pendingEmailRequestedAt: REQUESTED_AT,
      }),
    ];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("requests the email again for the address awaiting and restarts its 7 days", async () => {
    const response = await sendAgain();

    expect(response.status).toBe(200);
    expect(storedReviewer()?.pendingEmail).toBe("jane@client.example");
    expect(
      (storedReviewer()?.pendingEmailRequestedAt as Date).getTime(),
    ).toBeGreaterThan(REQUESTED_AT.getTime());
    expect(inngestSendDouble).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { reviewerId: REVIEWER_ID, feedbackId: null },
      }),
    );
  });

  it("refuses a browser that is not the Reviewer", async () => {
    const response = await sendAgain(null);

    expect(response.status).toBe(401);
    expect(storedReviewer()?.pendingEmailRequestedAt).toEqual(REQUESTED_AT);
    expect(inngestSendDouble).not.toHaveBeenCalled();
  });

  it("shares the counters of asking for a link", async () => {
    const chargedKeys = countRateLimits({ [REVIEWER_COUNTER]: 11 });

    const response = await sendAgain();

    expect(response.status).toBe(429);
    expect(chargedKeys()).toEqual([REVIEWER_COUNTER]);
    expect(inngestSendDouble).not.toHaveBeenCalled();
  });

  it("is refused past the Project's hundred an hour", async () => {
    countRateLimits({ [PROJECT_COUNTER]: 101 });

    const response = await sendAgain();

    expect(response.status).toBe(429);
    expect(inngestSendDouble).not.toHaveBeenCalled();
  });
});
