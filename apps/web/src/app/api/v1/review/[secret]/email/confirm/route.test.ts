/**
 * Contract tests for `POST /api/v1/review/:secret/email/confirm`, the
 * "Confirm email address" button of the Share link page opened from a
 * confirmation email. Confirming needs the Share link and the confirmation
 * secret only, not the browser-held Reviewer secret.
 */

import { fingerprintReviewerEmail } from "@/app/_domains/project";
import { signEmailConfirmation } from "@/app/_domains/project/_helpers/email-confirmation-link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  blockRateLimit,
  OTHER_REVIEWER_ID,
  otherReviewerRow,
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

const ADDRESS = "jane@client.example";

function confirm(
  body: unknown,
  { reviewerSecret = null }: { reviewerSecret?: string | null } = {},
) {
  return POST(
    reviewRequest(reviewUrl("/email/confirm"), {
      method: "POST",
      reviewerSecret,
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    }),
    reviewRouteParams(),
  );
}

function confirmationOf(reviewerId: string, pendingEmail = ADDRESS) {
  return {
    reviewerId,
    confirmation: signEmailConfirmation({ reviewerId, pendingEmail }),
  };
}

function storedReviewer(id = REVIEWER_ID) {
  return reviewApiTables.reviewers.find((row) => row.id === id);
}

const deadLink = {
  error: "This confirmation link no longer works. Enter your address again.",
  code: "confirmation_link_dead",
};

describe("POST /api/v1/review/:secret/email/confirm", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
    resetReviewApiDoubles();
    reviewApiTables.reviewers = [
      reviewerRow({
        pendingEmail: ADDRESS,
        pendingEmailRequestedAt: new Date(),
      }),
    ];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("makes the address the Reviewer's, from a browser that never claimed the name", async () => {
    const response = await confirm(confirmationOf(REVIEWER_ID));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ email: ADDRESS });
    expect(storedReviewer()).toMatchObject({
      email: ADDRESS,
      pendingEmail: null,
      pendingEmailRequestedAt: null,
    });
    expect(storedReviewer()?.emailConfirmedAt).toBeInstanceOf(Date);
  });

  it("erases a stop recorded for the address", async () => {
    reviewApiTables.reviewers = [
      reviewerRow({
        pendingEmail: ADDRESS,
        pendingEmailRequestedAt: new Date(),
        stoppedEmailFingerprints: [fingerprintReviewerEmail(ADDRESS)],
      }),
    ];

    await confirm(confirmationOf(REVIEWER_ID));

    expect(storedReviewer()?.stoppedEmailFingerprints).toEqual([]);
  });

  it("lets two Reviewers of one Video confirm the same address", async () => {
    reviewApiTables.reviewers.push(
      otherReviewerRow({
        pendingEmail: ADDRESS,
        pendingEmailRequestedAt: new Date(),
      }),
    );

    const first = await confirm(confirmationOf(REVIEWER_ID));
    const second = await confirm(confirmationOf(OTHER_REVIEWER_ID));

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(storedReviewer()?.email).toBe(ADDRESS);
    expect(storedReviewer(OTHER_REVIEWER_ID)?.email).toBe(ADDRESS);
  });

  it("answers a link for a replaced address with the neutral line and confirms nothing", async () => {
    const response = await confirm(
      confirmationOf(REVIEWER_ID, "first@client.example"),
    );

    expect(response.status).toBe(410);
    expect(await response.json()).toEqual(deadLink);
    expect(storedReviewer()?.email).toBeNull();
  });

  it("answers a link older than 7 days with the neutral line", async () => {
    reviewApiTables.reviewers = [
      reviewerRow({
        pendingEmail: ADDRESS,
        pendingEmailRequestedAt: new Date(Date.now() - 8 * 24 * 3_600_000),
      }),
    ];

    const response = await confirm(confirmationOf(REVIEWER_ID));

    expect(response.status).toBe(410);
    expect(storedReviewer()?.email).toBeNull();
  });

  it("answers a Reviewer of another Video with the neutral line", async () => {
    reviewApiTables.reviewers = [
      reviewerRow({
        videoId: "video_2",
        pendingEmail: ADDRESS,
        pendingEmailRequestedAt: new Date(),
      }),
    ];

    const response = await confirm(confirmationOf(REVIEWER_ID));

    expect(response.status).toBe(410);
    expect(storedReviewer()?.email).toBeNull();
  });

  it("answers a malformed body with the neutral line", async () => {
    const response = await confirm({ confirmation: 42 });

    expect(response.status).toBe(410);
    expect(await response.json()).toEqual(deadLink);
  });

  it("is charged to the page's write counter", async () => {
    blockRateLimit();

    const response = await confirm(confirmationOf(REVIEWER_ID));

    expect(response.status).toBe(429);
    expect(storedReviewer()?.email).toBeNull();
  });
});
