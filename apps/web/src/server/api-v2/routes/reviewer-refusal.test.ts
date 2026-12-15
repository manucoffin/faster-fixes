import { describe, expect, it } from "vitest";

import {
  InviteEmailCeilingReachedError,
  InviteRecentlySentError,
  ReviewerEmailsStoppedError,
  ReviewerHasNoEmailError,
  ReviewerHasNoLinkError,
  ReviewerInactiveError,
  ReviewerLinkUnavailableError,
} from "@/app/_domains/project";

import { errorProblem } from "../error-problem";
import { rethrowReviewerRefusal } from "./reviewer-refusal";

const NOW = new Date("2026-12-15T10:00:00.000Z");
const IN_AN_HOUR = new Date("2026-12-15T11:00:00.000Z");

/** The problem response a Reviewer route answers for `error`. */
async function answerFor(error: unknown) {
  let thrown: unknown;
  try {
    rethrowReviewerRefusal(error, NOW);
  } catch (caught) {
    thrown = caught;
  }
  const response = errorProblem(thrown, "request_1");
  return {
    status: response.status,
    retryAfter: response.headers.get("Retry-After"),
    body: (await response.json()) as Record<string, unknown>,
  };
}

describe("rethrowReviewerRefusal", () => {
  it.each([
    [new ReviewerHasNoLinkError(), "reviewer_has_no_link"],
    [new ReviewerInactiveError(), "reviewer_inactive"],
    [new ReviewerHasNoEmailError(), "reviewer_has_no_email"],
    [new ReviewerEmailsStoppedError(), "reviewer_emails_stopped"],
    [new ReviewerLinkUnavailableError(), "reviewer_link_unavailable"],
  ])("answers 400 with the refusal's code (%#)", async (error, code) => {
    const { status, body, retryAfter } = await answerFor(error);

    expect(status).toBe(400);
    expect(body.code).toBe(code);
    expect(retryAfter).toBeNull();
  });

  it.each([
    [new InviteRecentlySentError(IN_AN_HOUR), "invite_recently_sent"],
    [
      new InviteEmailCeilingReachedError(IN_AN_HOUR),
      "invite_email_ceiling_reached",
    ],
  ])(
    "answers 429 with retry_after and Retry-After (%#)",
    async (error, code) => {
      const { status, body, retryAfter } = await answerFor(error);

      expect(status).toBe(429);
      expect(body).toMatchObject({ code, retry_after: 3600 });
      expect(retryAfter).toBe("3600");
    },
  );

  it("leaves any other error to the app's error handler", () => {
    const error = new Error("boom");

    expect(() => rethrowReviewerRefusal(error, NOW)).toThrow(error);
  });
});
