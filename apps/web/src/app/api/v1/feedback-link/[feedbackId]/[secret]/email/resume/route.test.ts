/**
 * Contract tests for
 * `POST /api/v1/feedback-link/:feedbackId/:secret/email/resume`, "Turn emails
 * back on" on the "Replies by email" card. They assert on responses and on what was
 * stored. The double has no Activity or Webhook table: writing to one would
 * throw.
 */

import { rateLimitRow } from "@/server/rate-limit/rate-limit-test-doubles";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  chargedKeys,
  FEEDBACK_ID,
  LINK_GENERATION,
  resetFeedbackLinkDoubles,
  storedReviewer,
  type Row,
  validSecret,
} from "../../../../_helpers/feedback-link-test-doubles";

const prismaDouble = {
  feedback: { findUnique: vi.fn() },
  reviewer: { findUnique: vi.fn(), update: vi.fn() },
  $queryRaw: vi.fn(),
};

const inngestDouble = { send: vi.fn() };

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));
vi.mock("@/server/inngest", () => ({ inngest: inngestDouble }));

const { POST } = await import("./route");
const { fingerprintReviewerEmail } = await import("@/app/_domains/project");

const CONFIRMED_AT = new Date("2026-12-01T10:00:00Z");

let reviewer: Row;

function act(secret = validSecret()) {
  return POST(
    new NextRequest(
      `https://app.test/api/v1/feedback-link/${FEEDBACK_ID}/${secret}/email/resume`,
      { method: "POST" },
    ),
    { params: Promise.resolve({ feedbackId: FEEDBACK_ID, secret }) },
  );
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  // The Stopped state: the address used the Stop link, as did an older one.
  reviewer = storedReviewer({
    email: "jane@client.example",
    emailConfirmedAt: CONFIRMED_AT,
    stoppedEmailFingerprints: [
      fingerprintReviewerEmail("old@client.example"),
      fingerprintReviewerEmail("jane@client.example"),
    ],
  });
  resetFeedbackLinkDoubles(prismaDouble, reviewer);
  inngestDouble.send.mockResolvedValue({ ids: ["event_1"] });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /api/v1/feedback-link/:feedbackId/:secret/email/resume", () => {
  it("erases the stop of the current address only, and keeps the address", async () => {
    const response = await act();

    expect(response.status).toBe(204);
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(reviewer).toMatchObject({
      email: "jane@client.example",
      emailConfirmedAt: CONFIRMED_AT,
      stoppedEmailFingerprints: [
        fingerprintReviewerEmail("old@client.example"),
      ],
      token: "token_hash",
      linkGeneration: LINK_GENERATION,
    });
    expect(inngestDouble.send).not.toHaveBeenCalled();
  });

  it("is charged to the page's write counter", async () => {
    await act();

    expect(chargedKeys(prismaDouble.$queryRaw)).toEqual([
      `v1:feedback-page:submit:${FEEDBACK_ID}`,
    ]);
  });

  it("refuses beyond the page's write counter and changes nothing", async () => {
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(61));

    const response = await act();

    expect(response.status).toBe(429);
    expect(reviewer.stoppedEmailFingerprints).toHaveLength(2);
  });

  it("answers a deactivated Reviewer as a dead link and changes nothing", async () => {
    reviewer.isActive = false;

    const response = await act();

    expect(response.status).toBe(404);
    expect(reviewer.stoppedEmailFingerprints).toHaveLength(2);
  });
});
