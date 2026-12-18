import { fingerprintReviewerEmail } from "@/app/_domains/project";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildReviewerEmailCard } from "./reviewer-email-card";

const SWITCHES = {
  notifyReviewerOnReply: true,
  notifyReviewerOnResolved: false,
};

function card(
  reviewer: Partial<Parameters<typeof buildReviewerEmailCard>[0]["reviewer"]>,
  project = SWITCHES,
) {
  return buildReviewerEmailCard({
    reviewer: {
      email: null,
      pendingEmail: null,
      emailConfirmedAt: null,
      stoppedEmailFingerprints: [],
      ...reviewer,
    },
    project,
  });
}

describe("The Replies by email card", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("asks a Reviewer with no address", () => {
    expect(card({})).toEqual({
      state: "asked",
      email: null,
      pendingEmail: null,
      addedByOrganization: false,
      sendsEmails: true,
    });
  });

  it("waits once an address awaits confirmation", () => {
    expect(card({ pendingEmail: "marie@example.com" })).toMatchObject({
      state: "waiting",
      email: null,
      pendingEmail: "marie@example.com",
    });
  });

  it("says a Member's address was added by the Organization, and a confirmed one was not", () => {
    expect(card({ email: "marie@example.com" })).toMatchObject({
      state: "confirmed",
      addedByOrganization: true,
    });
    expect(
      card({ email: "marie@example.com", emailConfirmedAt: new Date() }),
    ).toMatchObject({ state: "confirmed", addedByOrganization: false });
  });

  it("is changed while a new address awaits beside the live one", () => {
    expect(
      card({ email: "marie@example.com", pendingEmail: "m@example.org" }),
    ).toMatchObject({ state: "changed", email: "marie@example.com" });
  });

  it("is stopped when the live address used the Stop link", () => {
    expect(
      card({
        email: "marie@example.com",
        stoppedEmailFingerprints: [
          fingerprintReviewerEmail("marie@example.com"),
        ],
      }),
    ).toMatchObject({ state: "stopped" });
  });

  it("says when the Project sends no email to Reviewers", () => {
    expect(
      card(
        {},
        { notifyReviewerOnReply: false, notifyReviewerOnResolved: false },
      ).sendsEmails,
    ).toBe(false);
    expect(
      card({}, { notifyReviewerOnReply: false, notifyReviewerOnResolved: true })
        .sendsEmails,
    ).toBe(true);
  });
});
