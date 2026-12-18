/**
 * Contract tests for
 * `POST /api/v1/feedback-link/:feedbackId/:secret/email/resend`, "Send again"
 * on the "Replies by email" card. They assert on responses, on what was stored
 * and on the event that sends the email. The double has no Activity or
 * Webhook table: writing to one would throw.
 */

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaDouble = {
  feedback: { findUnique: vi.fn() },
  reviewer: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  $queryRaw: vi.fn(),
};

const inngestDouble = { send: vi.fn() };

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));
vi.mock("@/server/inngest", () => ({ inngest: inngestDouble }));

const { POST } = await import("./route");
const { signFeedbackLink } =
  await import("@/app/_domains/feedback/_helpers/feedback-link");

const REVIEWER_ID = "reviewer_1";
const FEEDBACK_ID = "feedback_1";
const LINK_GENERATION = "generation_1";
const REQUESTED_AT = new Date(Date.now() - 3_600_000);
const CONFIRMED_AT = new Date("2026-12-01T10:00:00Z");

type Row = Record<string, unknown>;

let reviewer: Row;

function storedFeedback(id: string): Row {
  return {
    id,
    projectId: "project_1",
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

function act(
  secret = signFeedbackLink({
    feedbackId: FEEDBACK_ID,
    reviewerId: REVIEWER_ID,
    linkGeneration: LINK_GENERATION,
  }),
) {
  return POST(
    new NextRequest(
      `https://app.test/api/v1/feedback-link/${FEEDBACK_ID}/${secret}/email/resend`,
      { method: "POST" },
    ),
    { params: Promise.resolve({ feedbackId: FEEDBACK_ID, secret }) },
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
  // The Changed state: a confirmed address, and another one awaiting.
  reviewer = {
    id: REVIEWER_ID,
    isActive: true,
    linkGeneration: LINK_GENERATION,
    token: "token_hash",
    invitedAt: null,
    email: "jane@client.example",
    pendingEmail: "jane.pro@client.example",
    pendingEmailRequestedAt: REQUESTED_AT,
    emailConfirmedAt: CONFIRMED_AT,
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
  prismaDouble.reviewer.findUnique.mockImplementation(async () => ({
    ...reviewer,
  }));
  prismaDouble.reviewer.update.mockImplementation(
    async ({ data }: { data: Row }) => Object.assign(reviewer, data),
  );
  prismaDouble.reviewer.updateMany.mockImplementation(
    async ({ data }: { data: Row }) => {
      Object.assign(reviewer, data);
      return { count: 1 };
    },
  );
  prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(1));
  inngestDouble.send.mockResolvedValue({ ids: ["event_1"] });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /api/v1/feedback-link/:feedbackId/:secret/email/resend", () => {
  it("restarts the 7 days of the address awaiting and requests its email again", async () => {
    const response = await act();

    expect(response.status).toBe(204);
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(reviewer).toMatchObject({
      email: "jane@client.example",
      pendingEmail: "jane.pro@client.example",
    });
    expect(
      (reviewer.pendingEmailRequestedAt as Date).getTime(),
    ).toBeGreaterThan(REQUESTED_AT.getTime());
    expect(inngestDouble.send).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "reviewer/email-confirmation.requested",
        data: { reviewerId: REVIEWER_ID, feedbackId: FEEDBACK_ID },
      }),
    );
  });

  it("counts against the Reviewer's and the Project's confirmation requests", async () => {
    await act();

    expect(chargedKeys()).toEqual([
      `v1:reviewer-email-confirmation:${REVIEWER_ID}`,
      "v1:reviewer-email-confirmation:project:project_1",
    ]);
  });

  it("refuses the eleventh request of the hour in the rate-limit shape and sends nothing", async () => {
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(11));

    const response = await act();

    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ code: "rate_limited" });
    expect(reviewer.pendingEmailRequestedAt).toEqual(REQUESTED_AT);
    expect(inngestDouble.send).not.toHaveBeenCalled();
  });

  it("refuses the hundred and first request of the hour for the Project and sends nothing", async () => {
    prismaDouble.$queryRaw
      .mockResolvedValueOnce(rateLimitRow(1))
      .mockResolvedValueOnce(rateLimitRow(101));

    const response = await act();

    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ code: "rate_limited" });
    expect(reviewer.pendingEmailRequestedAt).toEqual(REQUESTED_AT);
    expect(inngestDouble.send).not.toHaveBeenCalled();
  });

  it("answers a success and sends nothing when no address awaits any more", async () => {
    reviewer.pendingEmail = null;
    reviewer.pendingEmailRequestedAt = null;

    const response = await act();

    expect(response.status).toBe(204);
    expect(inngestDouble.send).not.toHaveBeenCalled();
  });

  it("answers a dead link with the neutral 404 and sends nothing", async () => {
    const response = await act("not-the-secret");

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "link_not_found" });
    expect(inngestDouble.send).not.toHaveBeenCalled();
  });
});
