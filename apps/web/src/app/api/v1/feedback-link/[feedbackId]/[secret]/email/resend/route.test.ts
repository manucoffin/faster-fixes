/**
 * Contract tests for
 * `POST /api/v1/feedback-link/:feedbackId/:secret/email/resend`, "Send again"
 * on the "Replies by email" card. They assert on responses, on what was stored
 * and on the event that sends the email. The double has no Activity or
 * Webhook table: writing to one would throw.
 */

import { rateLimitRow } from "@/server/rate-limit/rate-limit-test-doubles";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  chargedKeys,
  FEEDBACK_ID,
  resetFeedbackLinkDoubles,
  REVIEWER_ID,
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

const REQUESTED_AT = new Date(Date.now() - 3_600_000);
const CONFIRMED_AT = new Date("2026-12-01T10:00:00Z");

let reviewer: Row;

function act(secret = validSecret()) {
  return POST(
    new NextRequest(
      `https://app.test/api/v1/feedback-link/${FEEDBACK_ID}/${secret}/email/resend`,
      { method: "POST" },
    ),
    { params: Promise.resolve({ feedbackId: FEEDBACK_ID, secret }) },
  );
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  // The Changed state: a confirmed address, and another one awaiting.
  reviewer = storedReviewer({
    email: "jane@client.example",
    pendingEmail: "jane.pro@client.example",
    pendingEmailRequestedAt: REQUESTED_AT,
    emailConfirmedAt: CONFIRMED_AT,
  });
  resetFeedbackLinkDoubles(prismaDouble, reviewer);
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

    expect(chargedKeys(prismaDouble.$queryRaw)).toEqual([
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
