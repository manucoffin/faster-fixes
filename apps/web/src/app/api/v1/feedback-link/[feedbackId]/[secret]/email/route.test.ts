/**
 * Contract tests for `POST /api/v1/feedback-link/:feedbackId/:secret/email`,
 * the Reviewer asking for a confirmation link from the "Replies by email"
 * card. They assert on responses, on what was stored and on the event that
 * sends the email. The double has no Activity or Webhook table: writing to
 * one would throw.
 */

import { rateLimitRow } from "@/server/rate-limit/rate-limit-test-doubles";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  chargedKeys,
  LINK_GENERATION,
  PROJECT_ID,
  resetFeedbackLinkDoubles,
  REVIEWER_ID,
  storedReviewer,
  type Row,
  validSecret,
} from "../../../_helpers/feedback-link-test-doubles";

const prismaDouble = {
  feedback: { findUnique: vi.fn() },
  reviewer: { findUnique: vi.fn(), update: vi.fn() },
  $queryRaw: vi.fn(),
};

const inngestDouble = { send: vi.fn() };

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));
vi.mock("@/server/inngest", () => ({ inngest: inngestDouble }));

const { POST } = await import("./route");

const REVIEWER_COUNTER = `v1:reviewer-email-confirmation:${REVIEWER_ID}`;
const PROJECT_COUNTER = `v1:reviewer-email-confirmation:project:${PROJECT_ID}`;

let reviewer: Row;

function askForLink(
  body: unknown,
  {
    feedbackId = "feedback_1",
    secret = validSecret({ feedbackId }),
  }: { feedbackId?: string; secret?: string } = {},
) {
  return POST(
    new NextRequest(
      `https://app.test/api/v1/feedback-link/${feedbackId}/${secret}/email`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: typeof body === "string" ? body : JSON.stringify(body),
      },
    ),
    { params: Promise.resolve({ feedbackId, secret }) },
  );
}

/** The count each limiter row reaches on its next charge; 1 by default. */
let nextCounts: Record<string, number>;

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  reviewer = storedReviewer();
  resetFeedbackLinkDoubles(prismaDouble, reviewer);
  nextCounts = {};
  prismaDouble.$queryRaw.mockImplementation(async (...call: unknown[]) =>
    rateLimitRow(nextCounts[call[2] as string] ?? 1),
  );
  inngestDouble.send.mockResolvedValue({ ids: ["event_1"] });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /api/v1/feedback-link/:feedbackId/:secret/email", () => {
  it("stores the address as awaiting confirmation and requests its email", async () => {
    const response = await askForLink({ email: "  Jane@Client.Example " });

    expect(response.status).toBe(204);
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(reviewer).toMatchObject({
      email: null,
      pendingEmail: "jane@client.example",
      emailConfirmedAt: null,
      token: "token_hash",
      linkGeneration: LINK_GENERATION,
      invitedAt: null,
    });
    expect(reviewer.pendingEmailRequestedAt).toBeInstanceOf(Date);
    expect(inngestDouble.send).toHaveBeenCalledTimes(1);
    expect(inngestDouble.send).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "reviewer/email-confirmation.requested",
        data: { reviewerId: REVIEWER_ID, feedbackId: "feedback_1" },
      }),
    );
  });

  it("refuses an invalid address on the field and stores nothing", async () => {
    const response = await askForLink({ email: "jane@" });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Enter a valid email address.",
      code: "invalid_request",
    });
    expect(reviewer.pendingEmail).toBeNull();
    expect(inngestDouble.send).not.toHaveBeenCalled();
  });

  it("counts per Reviewer, whichever of their Feedback links the request came through, and per Project", async () => {
    await askForLink({ email: "jane@client.example" });
    await askForLink(
      { email: "jane@client.example" },
      { feedbackId: "feedback_2" },
    );

    expect(chargedKeys(prismaDouble.$queryRaw)).toEqual([
      REVIEWER_COUNTER,
      PROJECT_COUNTER,
      REVIEWER_COUNTER,
      PROJECT_COUNTER,
    ]);
  });

  it("refuses the eleventh request of the hour in the rate-limit shape and stores nothing", async () => {
    nextCounts[REVIEWER_COUNTER] = 11;

    const response = await askForLink({ email: "jane@client.example" });

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).not.toBeNull();
    expect(await response.json()).toMatchObject({ code: "rate_limited" });
    expect(reviewer.pendingEmail).toBeNull();
    expect(inngestDouble.send).not.toHaveBeenCalled();
  });

  it("leaves the Project's counter alone when the Reviewer's refuses", async () => {
    nextCounts[REVIEWER_COUNTER] = 11;

    await askForLink({ email: "jane@client.example" });

    expect(chargedKeys(prismaDouble.$queryRaw)).toEqual([REVIEWER_COUNTER]);
  });

  it("refuses the hundred and first request of the hour for the Project in the rate-limit shape and stores nothing", async () => {
    nextCounts[PROJECT_COUNTER] = 101;

    const response = await askForLink({ email: "jane@client.example" });

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).not.toBeNull();
    expect(response.headers.get("X-RateLimit-Limit")).toBe("100");
    expect(await response.json()).toMatchObject({ code: "rate_limited" });
    expect(reviewer.pendingEmail).toBeNull();
    expect(inngestDouble.send).not.toHaveBeenCalled();
  });

  it("accepts the tenth request of the hour for the Reviewer and the hundredth for the Project", async () => {
    nextCounts[REVIEWER_COUNTER] = 10;
    nextCounts[PROJECT_COUNTER] = 100;

    const response = await askForLink({ email: "jane@client.example" });

    expect(response.status).toBe(204);
  });

  it("answers a success and changes nothing for the address the Reviewer already holds", async () => {
    reviewer.email = "jane@client.example";

    const response = await askForLink({ email: "jane@client.example" });

    expect(response.status).toBe(204);
    expect(reviewer.pendingEmail).toBeNull();
    expect(inngestDouble.send).not.toHaveBeenCalled();
  });

  it("answers a dead link with the neutral 404 and stores nothing", async () => {
    const response = await askForLink(
      { email: "jane@client.example" },
      { secret: "not-the-secret" },
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "This link no longer works.",
      code: "link_not_found",
    });
    expect(reviewer.pendingEmail).toBeNull();
  });

  it("answers a deactivated Reviewer as a dead link", async () => {
    reviewer.isActive = false;

    const response = await askForLink({ email: "jane@client.example" });

    expect(response.status).toBe(404);
    expect(reviewer.pendingEmail).toBeNull();
  });
});
