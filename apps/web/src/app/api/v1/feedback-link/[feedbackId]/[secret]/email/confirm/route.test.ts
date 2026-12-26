/**
 * Contract tests for
 * `POST /api/v1/feedback-link/:feedbackId/:secret/email/confirm`, the Reviewer
 * confirming their address from the page a confirmation email opened. They
 * assert on responses and on what was stored. The double has no Activity or
 * Webhook table and no event client: using one would throw.
 */

import { rateLimitRow } from "@/server/rate-limit/rate-limit-test-doubles";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  chargedKeys,
  FEEDBACK_ID,
  LINK_GENERATION,
  resetFeedbackLinkDoubles,
  REVIEWER_ID,
  storedReviewer,
  type Row,
  validSecret,
} from "../../../../_helpers/feedback-link-test-doubles";

const prismaDouble = {
  feedback: { findUnique: vi.fn() },
  reviewer: { findUnique: vi.fn(), updateMany: vi.fn() },
  $queryRaw: vi.fn(),
};

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));

const { POST } = await import("./route");
const { fingerprintReviewerEmail, withEmailConfirmation } =
  await import("@/app/_domains/project");

let reviewer: Row;

/** The confirmation secret an email for `pendingEmail` carries. */
function emailedSecret(pendingEmail = "jane@client.example") {
  return new URL(
    withEmailConfirmation("https://app.test/p", {
      reviewerId: REVIEWER_ID,
      pendingEmail,
    }),
  ).searchParams.get("confirm")!;
}

function confirm(body: unknown, secret = validSecret()) {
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

const deadConfirmation = {
  error: "This confirmation link no longer works. Enter your address again.",
  code: "confirmation_link_dead",
};

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  reviewer = storedReviewer({
    pendingEmail: "jane@client.example",
    pendingEmailRequestedAt: new Date(Date.now() - 3_600_000),
  });
  resetFeedbackLinkDoubles(prismaDouble, reviewer);
  prismaDouble.reviewer.updateMany.mockImplementation(
    async ({ where, data }: { where: Row; data: Row }) => {
      if (where.pendingEmail !== reviewer.pendingEmail) return { count: 0 };
      Object.assign(reviewer, data);
      return { count: 1 };
    },
  );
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

    expect(chargedKeys(prismaDouble.$queryRaw)).toEqual([
      `v1:feedback-page:submit:${FEEDBACK_ID}`,
    ]);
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
