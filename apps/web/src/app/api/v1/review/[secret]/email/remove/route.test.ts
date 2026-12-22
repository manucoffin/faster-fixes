/**
 * Contract tests for `POST /api/v1/review/:secret/email/remove`, "Stop emails"
 * and "Remove address" on the "Replies by email" card of the Share link page.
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

describe("POST /api/v1/review/:secret/email/remove", () => {
  beforeEach(() => {
    resetReviewApiDoubles();
    reviewApiTables.reviewers = [
      reviewerRow({
        email: "jane@client.example",
        emailConfirmedAt: new Date(),
        pendingEmail: "jane@new.example",
        pendingEmailRequestedAt: new Date(),
        stoppedEmailFingerprints: ["fingerprint_1"],
      }),
    ];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("erases the address and the one awaiting, and keeps the stopped fingerprints", async () => {
    const response = await act("remove");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      emailCard: { state: "asked", email: null },
    });
    expect(storedReviewer()).toMatchObject({
      email: null,
      emailConfirmedAt: null,
      pendingEmail: null,
      pendingEmailRequestedAt: null,
      stoppedEmailFingerprints: ["fingerprint_1"],
    });
  });

  it("refuses a browser that is not the Reviewer", async () => {
    const response = await act("remove", null);

    expect(response.status).toBe(401);
    expect(storedReviewer()?.email).toBe("jane@client.example");
  });

  it("is charged to the page's write counter", async () => {
    blockRateLimit();

    const response = await act("remove");

    expect(response.status).toBe(429);
    expect(storedReviewer()?.email).toBe("jane@client.example");
  });
});
