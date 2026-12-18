/**
 * Contract tests for
 * `POST /api/v1/feedback-link/:feedbackId/:secret/email/remove`, "Stop emails"
 * and "Remove address" on the "Replies by email" card. They assert on responses and on what was
 * stored. The double has no Activity or Webhook table: writing to one would
 * throw.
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
const { fingerprintReviewerEmail } = await import("@/app/_domains/project");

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
      `https://app.test/api/v1/feedback-link/${FEEDBACK_ID}/${secret}/email/remove`,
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
  // The Stopped state, with a new address awaiting confirmation too.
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
    stoppedEmailFingerprints: [fingerprintReviewerEmail("jane@client.example")],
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

describe("POST /api/v1/feedback-link/:feedbackId/:secret/email/remove", () => {
  it("erases the address, its confirmed time and the address awaiting, and keeps the stop", async () => {
    const response = await act();

    expect(response.status).toBe(204);
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(reviewer).toMatchObject({
      email: null,
      emailConfirmedAt: null,
      pendingEmail: null,
      pendingEmailRequestedAt: null,
      stoppedEmailFingerprints: [
        fingerprintReviewerEmail("jane@client.example"),
      ],
      token: "token_hash",
      linkGeneration: LINK_GENERATION,
      invitedAt: null,
    });
    expect(inngestDouble.send).not.toHaveBeenCalled();
  });

  it("is charged to the page's write counter", async () => {
    await act();

    expect(chargedKeys()).toEqual([`v1:feedback-page:submit:${FEEDBACK_ID}`]);
  });

  it("refuses beyond the page's write counter and changes nothing", async () => {
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(61));

    const response = await act();

    expect(response.status).toBe(429);
    expect(reviewer.email).toBe("jane@client.example");
  });

  it("answers a dead Feedback link with 404 and changes nothing", async () => {
    const response = await act("not-the-secret");

    expect(response.status).toBe(404);
    expect(reviewer.email).toBe("jane@client.example");
  });

  it("answers a deactivated Reviewer as a dead link and changes nothing", async () => {
    reviewer.isActive = false;

    const response = await act();

    expect(response.status).toBe(404);
    expect(reviewer.email).toBe("jane@client.example");
  });
});
