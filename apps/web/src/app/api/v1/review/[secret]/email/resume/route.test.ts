/**
 * Contract tests for `POST /api/v1/review/:secret/email/resume`, "Turn emails
 * back on" on the "Replies by email" card of the Share link page.
 */

import { fingerprintReviewerEmail } from "@/app/_domains/project";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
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

describe("POST /api/v1/review/:secret/email/resume", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
    resetReviewApiDoubles();
    reviewApiTables.reviewers = [
      reviewerRow({
        email: "jane@client.example",
        stoppedEmailFingerprints: [
          fingerprintReviewerEmail("jane@client.example"),
          fingerprintReviewerEmail("old@client.example"),
        ],
      }),
    ];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("erases the stop of the Reviewer's address only", async () => {
    const response = await act("resume");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      emailCard: { state: "confirmed", email: "jane@client.example" },
    });
    expect(storedReviewer()).toMatchObject({
      email: "jane@client.example",
      stoppedEmailFingerprints: [
        fingerprintReviewerEmail("old@client.example"),
      ],
    });
  });

  it("refuses a browser that is not the Reviewer", async () => {
    const response = await act("resume", null);

    expect(response.status).toBe(401);
    expect(storedReviewer()?.stoppedEmailFingerprints).toHaveLength(2);
  });
});
