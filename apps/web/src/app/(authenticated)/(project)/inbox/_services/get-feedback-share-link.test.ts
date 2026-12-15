import { generateShareLinkSecret } from "@/app/_domains/video/_helpers/share-link-secret";
import {
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getFeedbackShareLink } from "./get-feedback-share-link";

type FakeDb = NonNullable<Parameters<typeof getFeedbackShareLink>[1]>;

type FeedbackRow = {
  id: string;
  video: { shareTokenEncrypted: string } | null;
  project: { organizationId: string };
};

function fakeDb(
  feedback: FeedbackRow | null,
  membership: { id: string } | null = { id: "member_1" },
) {
  return {
    feedback: { findUnique: vi.fn().mockResolvedValue(feedback) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
  } as unknown as FakeDb;
}

const input = { feedbackId: "feedback_1", userId: "user_1" };

describe("getFeedbackShareLink", () => {
  let shareLink: ReturnType<typeof generateShareLinkSecret>;
  let videoFeedback: FeedbackRow;

  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
    vi.stubEnv("BASE_URL", "https://app.example.test");
    shareLink = generateShareLinkSecret();
    videoFeedback = {
      id: "feedback_1",
      video: { shareTokenEncrypted: shareLink.encrypted },
      project: { organizationId: "org_1" },
    };
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("gives any Member the Share link opening the page on the Feedback", async () => {
    const { url } = await getFeedbackShareLink(input, fakeDb(videoFeedback));

    expect(url).toBe(
      `https://app.example.test/review/${shareLink.secret}?feedback=feedback_1`,
    );
  });

  it("refuses a User who is not a Member of the Organization", async () => {
    await expect(
      getFeedbackShareLink(input, fakeDb(videoFeedback, null)),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("answers not found for an unknown Feedback", async () => {
    await expect(
      getFeedbackShareLink(input, fakeDb(null)),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("answers not found for a Feedback about a page", async () => {
    await expect(
      getFeedbackShareLink(input, fakeDb({ ...videoFeedback, video: null })),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("says the link cannot be shown once the auth secret was rotated", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "a-rotated-auth-secret");

    await expect(
      getFeedbackShareLink(input, fakeDb(videoFeedback)),
    ).rejects.toBeInstanceOf(PreconditionFailedError);
  });
});
