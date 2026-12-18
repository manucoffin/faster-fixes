/**
 * Contract tests for `POST /api/v1/review/:secret/email/cancel`, "Cancel" on
 * the "Replies by email" card of the Share link page.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  blockRateLimit,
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

const { POST } = await import("./route");

function act(action: string, reviewerSecret?: string | null) {
  return POST(
    reviewRequest(reviewUrl(`/email/${action}`), {
      method: "POST",
      reviewerSecret,
    }),
    reviewRouteParams(),
  );
}

function storedReviewer() {
  return reviewApiTables.reviewers.find((row) => row.id === REVIEWER_ID);
}

const CONFIRMED_AT = new Date("2026-11-01T00:00:00.000Z");

describe("POST /api/v1/review/:secret/email/cancel", () => {
  beforeEach(() => {
    resetReviewApiDoubles();
    reviewApiTables.reviewers = [
      reviewerRow({
        email: "jane@client.example",
        emailConfirmedAt: CONFIRMED_AT,
        pendingEmail: "jane@new.example",
        pendingEmailRequestedAt: new Date(),
      }),
    ];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("drops the address awaiting and keeps the confirmed one", async () => {
    const response = await act("cancel");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      emailCard: { state: "confirmed", pendingEmail: null },
    });
    expect(storedReviewer()).toMatchObject({
      email: "jane@client.example",
      emailConfirmedAt: CONFIRMED_AT,
      pendingEmail: null,
      pendingEmailRequestedAt: null,
    });
  });

  it("refuses a browser that is not the Reviewer", async () => {
    const response = await act("cancel", null);

    expect(response.status).toBe(401);
    expect(storedReviewer()?.pendingEmail).toBe("jane@new.example");
  });

  it("is charged to the page's write counter", async () => {
    blockRateLimit();

    const response = await act("cancel");

    expect(response.status).toBe(429);
    expect(storedReviewer()?.pendingEmail).toBe("jane@new.example");
  });
});
