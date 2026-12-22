import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isFeedbackLinkSecretValid } from "../_helpers/feedback-link";
import { getFeedbackLink } from "./get-feedback-link";

type FakeDb = NonNullable<Parameters<typeof getFeedbackLink>[1]>;

const pageFeedback = {
  id: "feedback_1",
  videoId: null as string | null,
  origin: "widget",
  reviewer: { id: "reviewer_1", linkGeneration: "generation_1" },
  project: { organizationId: "org_1" },
};

function fakeDb(
  feedback: typeof pageFeedback | null = pageFeedback,
  membership: { id: string } | null = { id: "member_1" },
) {
  return {
    feedback: { findUnique: vi.fn().mockResolvedValue(feedback) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
  } as unknown as FakeDb;
}

const input = { feedbackId: "feedback_1", userId: "user_1" };

describe("getFeedbackLink", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rebuilds a live Feedback link for any Member", async () => {
    const { url } = await getFeedbackLink(input, fakeDb());

    const match = url.match(/\/feedback\/feedback_1\/([\w-]+)$/);
    expect(match).not.toBeNull();
    expect(
      isFeedbackLinkSecretValid(match![1]!, {
        feedbackId: "feedback_1",
        reviewerId: "reviewer_1",
        linkGeneration: "generation_1",
      }),
    ).toBe(true);
  });

  it("gives the same link twice", async () => {
    const first = await getFeedbackLink(input, fakeDb());
    const second = await getFeedbackLink(input, fakeDb());

    expect(second.url).toBe(first.url);
  });

  it("refuses a User who is not a Member of the Organization", async () => {
    await expect(
      getFeedbackLink(input, fakeDb(pageFeedback, null)),
    ).rejects.toThrow(ForbiddenError);
  });

  it("reports an unknown Feedback as not found", async () => {
    await expect(getFeedbackLink(input, fakeDb(null))).rejects.toThrow(
      new NotFoundError("Feedback not found."),
    );
  });

  it.each([
    ["about a Video", { videoId: "video_1", origin: "video" }],
    ["imported", { origin: "import" }],
  ])("gives no link for a Feedback %s", async (_, change) => {
    await expect(
      getFeedbackLink(input, fakeDb({ ...pageFeedback, ...change })),
    ).rejects.toThrow(new NotFoundError("This Feedback has no Feedback link."));
  });
});
