/**
 * Contract tests for `POST /api/v1/review/:secret/email`, a Reviewer of a
 * Video asking for a confirmation link from the "Replies by email" card of the
 * Share link page. They assert on responses, on what was stored and on the
 * event that sends the email.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  blockRateLimit,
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
  SHARE_LINK_SECRET,
} from "../../_helpers/review-api-test-doubles";

vi.mock("@workspace/db", async () => {
  const { reviewApiPrisma } =
    await import("../../_helpers/review-api-test-doubles");
  return { prisma: reviewApiPrisma };
});

vi.mock("@/server/inngest", async () => {
  const { inngestSendDouble } =
    await import("../../_helpers/review-api-test-doubles");
  return { inngest: { send: inngestSendDouble } };
});

const { POST } = await import("./route");

const REVIEWER_COUNTER = `v1:reviewer-email-confirmation:${REVIEWER_ID}`;
const PROJECT_COUNTER = `v1:reviewer-email-confirmation:project:${PROJECT_ID}`;

function askForLink(
  body: unknown,
  {
    reviewerSecret,
    secret = SHARE_LINK_SECRET,
  }: { reviewerSecret?: string | null; secret?: string } = {},
) {
  return POST(
    reviewRequest(reviewUrl("/email", secret), {
      method: "POST",
      reviewerSecret,
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    }),
    reviewRouteParams({}, secret),
  );
}

function storedReviewer() {
  return reviewApiTables.reviewers.find((row) => row.id === REVIEWER_ID);
}

describe("POST /api/v1/review/:secret/email", () => {
  beforeEach(() => {
    resetReviewApiDoubles();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("stores the address as awaiting confirmation and requests its email for the Video", async () => {
    const response = await askForLink({ email: "  Jane@Client.Example " });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      emailCard: { state: "waiting", pendingEmail: "jane@client.example" },
    });
    expect(storedReviewer()).toMatchObject({
      email: null,
      pendingEmail: "jane@client.example",
      emailConfirmedAt: null,
    });
    expect(storedReviewer()?.pendingEmailRequestedAt).toBeInstanceOf(Date);
    expect(inngestSendDouble).toHaveBeenCalledTimes(1);
    expect(inngestSendDouble).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "reviewer/email-confirmation.requested",
        data: { reviewerId: REVIEWER_ID, feedbackId: null },
      }),
    );
  });

  it("refuses a browser that is not a Reviewer of the Video and stores nothing", async () => {
    const response = await askForLink(
      { email: "jane@client.example" },
      { reviewerSecret: null },
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: "reviewer_required" });
    expect(storedReviewer()?.pendingEmail).toBeNull();
    expect(inngestSendDouble).not.toHaveBeenCalled();
  });

  it("refuses a wrong Reviewer secret like a missing one", async () => {
    const response = await askForLink(
      { email: "jane@client.example" },
      { reviewerSecret: "not_the_secret" },
    );

    expect(response.status).toBe(401);
    expect(storedReviewer()?.pendingEmail).toBeNull();
  });

  it("refuses an invalid address on the field and stores nothing", async () => {
    const response = await askForLink({ email: "jane@" });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Enter a valid email address.",
      code: "invalid_request",
    });
    expect(storedReviewer()?.pendingEmail).toBeNull();
    expect(inngestSendDouble).not.toHaveBeenCalled();
  });

  it("counts per Reviewer and per Project", async () => {
    const chargedKeys = countRateLimits({});

    await askForLink({ email: "jane@client.example" });

    expect(chargedKeys()).toEqual([REVIEWER_COUNTER, PROJECT_COUNTER]);
  });

  it("refuses the eleventh request of the hour for the Reviewer and stores nothing", async () => {
    countRateLimits({ [REVIEWER_COUNTER]: 11 });

    const response = await askForLink({ email: "jane@client.example" });

    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ code: "rate_limited" });
    expect(storedReviewer()?.pendingEmail).toBeNull();
    expect(inngestSendDouble).not.toHaveBeenCalled();
  });

  it("refuses the hundred and first request of the hour for the Project and stores nothing", async () => {
    countRateLimits({ [PROJECT_COUNTER]: 101 });

    const response = await askForLink({ email: "jane@client.example" });

    expect(response.status).toBe(429);
    expect(response.headers.get("X-RateLimit-Limit")).toBe("100");
    expect(storedReviewer()?.pendingEmail).toBeNull();
    expect(inngestSendDouble).not.toHaveBeenCalled();
  });

  it("answers a success and changes nothing for the address the Reviewer already holds", async () => {
    reviewApiTables.reviewers = [reviewerRow({ email: "jane@client.example" })];

    const response = await askForLink({ email: "jane@client.example" });

    expect(response.status).toBe(200);
    expect(storedReviewer()?.pendingEmail).toBeNull();
    expect(inngestSendDouble).not.toHaveBeenCalled();
  });

  it("answers a replaced Share link with the neutral 404 and stores nothing", async () => {
    const response = await askForLink(
      { email: "jane@client.example" },
      { secret: "replaced_share_link" },
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "link_not_found" });
    expect(storedReviewer()?.pendingEmail).toBeNull();
  });

  it("is refused while the limiter refuses everything", async () => {
    blockRateLimit();

    const response = await askForLink({ email: "jane@client.example" });

    expect(response.status).toBe(429);
  });
});
