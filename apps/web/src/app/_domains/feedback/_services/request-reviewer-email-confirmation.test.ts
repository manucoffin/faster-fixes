import { NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import { requestReviewerEmailConfirmation } from "./request-reviewer-email-confirmation";
import { RequestReviewerEmailConfirmationSchema } from "./request-reviewer-email-confirmation.schema";

type FakeDb = NonNullable<
  NonNullable<Parameters<typeof requestReviewerEmailConfirmation>[1]>["db"]
>;

type StoredReviewer = {
  id: string;
  email: string | null;
  pendingEmail: string | null;
  pendingEmailRequestedAt: Date | null;
  emailConfirmedAt: Date | null;
  token: string;
  linkGeneration: string;
  invitedAt: Date | null;
};

const NOW = new Date("2026-12-18T10:00:00Z");

// One table of Reviewers, read and written as the database would, and the
// events the service requests.
function fakeWorld(initial: Partial<StoredReviewer> | null = {}) {
  const row: StoredReviewer | null =
    initial === null
      ? null
      : {
          id: "reviewer_1",
          email: null,
          pendingEmail: null,
          pendingEmailRequestedAt: null,
          emailConfirmedAt: null,
          token: "token_hash",
          linkGeneration: "generation_1",
          invitedAt: null,
          ...initial,
        };
  const db = {
    reviewer: {
      findUnique: vi.fn(() => Promise.resolve(row)),
      update: vi.fn(({ data }: { data: Partial<StoredReviewer> }) => {
        Object.assign(row!, data);
        return Promise.resolve(row);
      }),
    },
  } as unknown as FakeDb;
  const events: unknown[] = [];

  return {
    reviewer: () => row,
    events,
    ask: (email: string) =>
      requestReviewerEmailConfirmation(
        {
          reviewerId: "reviewer_1",
          feedbackId: "feedback_1",
          ...RequestReviewerEmailConfirmationSchema.parse({ email }),
        },
        {
          db,
          now: () => NOW,
          sendEvent: async (data) => {
            events.push(data);
          },
        },
      ),
  };
}

describe("requestReviewerEmailConfirmation", () => {
  it("stores the address trimmed and in lower case as awaiting, never as the Reviewer's address", async () => {
    const world = fakeWorld();

    const result = await world.ask("  Marie@Example.COM ");

    expect(result).toEqual({ requested: true });
    expect(world.reviewer()).toMatchObject({
      email: null,
      pendingEmail: "marie@example.com",
      pendingEmailRequestedAt: NOW,
      emailConfirmedAt: null,
    });
  });

  it("requests the confirmation email naming the Reviewer and the Feedback, never the address", async () => {
    const world = fakeWorld();

    await world.ask("marie@example.com");

    expect(world.events).toEqual([
      { reviewerId: "reviewer_1", feedbackId: "feedback_1" },
    ]);
  });

  it("leaves the Reviewer token, the link generation value and the Invite as they were", async () => {
    const world = fakeWorld();

    await world.ask("marie@example.com");

    expect(world.reviewer()).toMatchObject({
      token: "token_hash",
      linkGeneration: "generation_1",
      invitedAt: null,
    });
  });

  it("keeps a Member's address live while another one awaits", async () => {
    const world = fakeWorld({ email: "old@example.com" });

    await world.ask("new@example.com");

    expect(world.reviewer()).toMatchObject({
      email: "old@example.com",
      pendingEmail: "new@example.com",
    });
  });

  it("changes nothing and sends nothing for the address the Reviewer already holds", async () => {
    const world = fakeWorld({ email: "marie@example.com" });

    const result = await world.ask("Marie@example.com");

    expect(result).toEqual({ requested: false });
    expect(world.reviewer()?.pendingEmail).toBeNull();
    expect(world.events).toEqual([]);
  });

  it("refuses an address that is not a valid email address on the field", () => {
    const parsed = RequestReviewerEmailConfirmationSchema.safeParse({
      email: "marie@",
    });

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]).toMatchObject({
      path: ["email"],
      message: "Enter a valid email address.",
    });
  });

  it("refuses a Reviewer deleted since the link was checked", async () => {
    const world = fakeWorld(null);

    await expect(world.ask("marie@example.com")).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});
