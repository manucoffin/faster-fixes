/**
 * Contract tests for `POST /api/v1/feedback-link/:feedbackId/:secret/email`,
 * the Reviewer asking for a confirmation link from the "Replies by email"
 * card. They assert on responses, on what was stored and on the event that
 * sends the email. The double has no Activity or Webhook table: writing to
 * one would throw.
 */

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaDouble = {
  feedback: { findUnique: vi.fn() },
  reviewer: { findUnique: vi.fn(), update: vi.fn() },
  $queryRaw: vi.fn(),
};

const inngestDouble = { send: vi.fn() };

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));
vi.mock("@/server/inngest", () => ({ inngest: inngestDouble }));

const { POST } = await import("./route");
const { signFeedbackLink } =
  await import("@/app/_domains/feedback/_helpers/feedback-link");

const REVIEWER_ID = "reviewer_1";
const LINK_GENERATION = "generation_1";

type Row = Record<string, unknown>;

let reviewer: Row;

function storedFeedback(id: string): Row {
  return {
    id,
    videoId: null,
    origin: "widget",
    status: "new",
    description: "The button is hidden on mobile.",
    pageUrl: "https://client.example/pricing",
    screenshot: null,
    attachments: [],
    reviewer,
    project: {
      domain: "client.example",
      notifyReviewerOnReply: true,
      notifyReviewerOnResolved: false,
      organization: { name: "Acme Studio" },
    },
    comments: [],
  };
}

function secretFor(feedbackId: string) {
  return signFeedbackLink({
    feedbackId,
    reviewerId: REVIEWER_ID,
    linkGeneration: LINK_GENERATION,
  });
}

function askForLink(
  body: unknown,
  {
    feedbackId = "feedback_1",
    secret = secretFor(feedbackId),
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

function rateLimitRow(count: number) {
  return [{ count, lastRequest: BigInt(Date.now() - 1_800_000) }];
}

/** The limiter rows the route charged, by key. */
function chargedKeys() {
  return prismaDouble.$queryRaw.mock.calls.map(
    (call: unknown[]) => call[2] as string,
  );
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  reviewer = {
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
  };
  prismaDouble.feedback.findUnique.mockImplementation(
    async ({ where, select }: { where: Row; select: Row }) => {
      const row = storedFeedback(where.id as string);
      return Object.fromEntries(
        Object.keys(select).map((key) => [key, row[key]]),
      );
    },
  );
  prismaDouble.reviewer.findUnique.mockImplementation(async () => reviewer);
  prismaDouble.reviewer.update.mockImplementation(
    async ({ data }: { data: Row }) => Object.assign(reviewer, data),
  );
  prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(1));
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

  it("counts per Reviewer, whichever of their Feedback links the request came through", async () => {
    await askForLink({ email: "jane@client.example" });
    await askForLink(
      { email: "jane@client.example" },
      { feedbackId: "feedback_2" },
    );

    expect(chargedKeys()).toEqual([
      `v1:reviewer-email-confirmation:${REVIEWER_ID}`,
      `v1:reviewer-email-confirmation:${REVIEWER_ID}`,
    ]);
  });

  it("refuses the eleventh request of the hour in the rate-limit shape and stores nothing", async () => {
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(11));

    const response = await askForLink({ email: "jane@client.example" });

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).not.toBeNull();
    expect(await response.json()).toMatchObject({ code: "rate_limited" });
    expect(reviewer.pendingEmail).toBeNull();
    expect(inngestDouble.send).not.toHaveBeenCalled();
  });

  it("accepts the tenth request of the hour", async () => {
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(10));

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
