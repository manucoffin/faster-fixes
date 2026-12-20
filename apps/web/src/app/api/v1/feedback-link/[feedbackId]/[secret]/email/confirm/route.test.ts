/**
 * Contract tests for
 * `POST /api/v1/feedback-link/:feedbackId/:secret/email/confirm`, the Reviewer
 * confirming their address from the page a confirmation email opened. They
 * assert on responses and on what was stored. The double has no Activity or
 * Webhook table and no event client: using one would throw.
 */

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaDouble = {
  feedback: { findUnique: vi.fn() },
  reviewer: { findUnique: vi.fn(), updateMany: vi.fn() },
  $queryRaw: vi.fn(),
};

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));

const { POST } = await import("./route");
const { signFeedbackLink } =
  await import("@/app/_domains/feedback/_helpers/feedback-link");
const { fingerprintReviewerEmail, withEmailConfirmation } =
  await import("@/app/_domains/project");

const REVIEWER_ID = "reviewer_1";
const FEEDBACK_ID = "feedback_1";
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

function feedbackSecret() {
  return signFeedbackLink({
    feedbackId: FEEDBACK_ID,
    reviewerId: REVIEWER_ID,
    linkGeneration: LINK_GENERATION,
  });
}

/** The confirmation secret an email for `pendingEmail` carries. */
function emailedSecret(pendingEmail = "jane@client.example") {
  return new URL(
    withEmailConfirmation("https://app.test/p", {
      reviewerId: REVIEWER_ID,
      pendingEmail,
    }),
  ).searchParams.get("confirm")!;
}

function confirm(body: unknown, secret = feedbackSecret()) {
  return POST(
    new NextRequest(
      `https://app.test/api/v1/feedback-link/${FEEDBACK_ID}/${secret}/email/confirm`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    ),
    { params: Promise.resolve({ feedbackId: FEEDBACK_ID, secret }) },
  );
}

function rateLimitRow(count: number) {
  return [{ count, lastRequest: BigInt(Date.now() - 1_800_000) }];
}

const deadConfirmation = {
  error: "This confirmation link no longer works. Enter your address again.",
  code: "confirmation_link_dead",
};

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  reviewer = {
    id: REVIEWER_ID,
    isActive: true,
    linkGeneration: LINK_GENERATION,
    token: "token_hash",
    invitedAt: null,
    email: null,
    pendingEmail: "jane@client.example",
    pendingEmailRequestedAt: new Date(Date.now() - 3_600_000),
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
  prismaDouble.reviewer.findUnique.mockImplementation(async () => ({
    ...reviewer,
  }));
  prismaDouble.reviewer.updateMany.mockImplementation(
    async ({ where, data }: { where: Row; data: Row }) => {
      if (where.pendingEmail !== reviewer.pendingEmail) return { count: 0 };
      Object.assign(reviewer, data);
      return { count: 1 };
    },
  );
  prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(1));
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /api/v1/feedback-link/:feedbackId/:secret/email/confirm", () => {
  it("makes the awaiting address the Reviewer's address", async () => {
    const response = await confirm({ confirmation: emailedSecret() });

    expect(response.status).toBe(200);
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(await response.json()).toEqual({ email: "jane@client.example" });
    expect(reviewer).toMatchObject({
      email: "jane@client.example",
      pendingEmail: null,
      pendingEmailRequestedAt: null,
      token: "token_hash",
      linkGeneration: LINK_GENERATION,
      invitedAt: null,
    });
    expect(reviewer.emailConfirmedAt).toBeInstanceOf(Date);
  });

  it("erases the stop recorded for the confirmed address", async () => {
    reviewer.stoppedEmailFingerprints = [
      fingerprintReviewerEmail("jane@client.example"),
    ];

    await confirm({ confirmation: emailedSecret() });

    expect(reviewer.stoppedEmailFingerprints).toEqual([]);
  });

  it("is charged to the page's write counter", async () => {
    await confirm({ confirmation: emailedSecret() });

    expect(
      prismaDouble.$queryRaw.mock.calls.map(
        (call: unknown[]) => call[2] as string,
      ),
    ).toEqual([`v1:feedback-page:submit:${FEEDBACK_ID}`]);
  });

  it.each([
    [
      "for another address",
      () => ({ confirmation: emailedSecret("old@x.example") }),
    ],
    ["malformed", () => ({ confirmation: "nope" })],
    ["missing", () => ({})],
  ])(
    "answers a secret %s with the neutral line and confirms nothing",
    async (_, body) => {
      const response = await confirm(body());

      expect(response.status).toBe(410);
      expect(await response.json()).toEqual(deadConfirmation);
      expect(reviewer.email).toBeNull();
      expect(prismaDouble.reviewer.updateMany).not.toHaveBeenCalled();
    },
  );

  it("answers a secret older than 7 days with the neutral line", async () => {
    reviewer.pendingEmailRequestedAt = new Date(
      Date.now() - 7 * 24 * 3_600_000 - 1,
    );

    const response = await confirm({ confirmation: emailedSecret() });

    expect(response.status).toBe(410);
    expect(reviewer.email).toBeNull();
  });

  it("needs the Feedback link as well as the confirmation secret", async () => {
    const response = await confirm(
      { confirmation: emailedSecret() },
      "not-the-secret",
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "link_not_found" });
    expect(reviewer.email).toBeNull();
  });

  it("refuses beyond the page's write counter and confirms nothing", async () => {
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(61));

    const response = await confirm({ confirmation: emailedSecret() });

    expect(response.status).toBe(429);
    expect(reviewer.email).toBeNull();
  });
});
