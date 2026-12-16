import { describe, expect, it, vi } from "vitest";

import { updateVideoFeedbackDescription } from "./update-video-feedback-description";

type FakeDb = NonNullable<Parameters<typeof updateVideoFeedbackDescription>[1]>;
type Announcement = Parameters<
  NonNullable<Parameters<typeof updateVideoFeedbackDescription>[2]>
>[0];

const createdAt = new Date("2026-12-16T10:00:00.000Z");

/** A Video Feedback with no Screenshot, whose stored Description is `previous`. */
function fakeDb(previous: string) {
  const db = {
    feedback: {
      findUnique: vi.fn().mockResolvedValue({ description: previous }),
      update: vi.fn(({ data }: { data: { description: string } }) =>
        Promise.resolve({
          id: "feedback_1",
          status: "new",
          description: data.description,
          pageUrl: null,
          clickX: null,
          clickY: null,
          selector: null,
          metadata: null,
          createdAt,
          startMs: 1000,
          endMs: null,
          frameX: null,
          frameY: null,
          frameWidth: null,
          frameHeight: null,
          reviewer: { id: "reviewer_1", name: "Dana" },
          screenshot: null,
        }),
      ),
    },
    activityEntry: { create: vi.fn() },
    $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>) => run(db)),
  };
  return db as unknown as FakeDb;
}

const byReviewer = {
  feedbackId: "feedback_1",
  actor: { kind: "reviewer" as const, reviewerId: "reviewer_1" },
  actorName: "Dana",
};

describe("updateVideoFeedbackDescription, from a Video review", () => {
  it("announces an edited Description with the Reviewer as Actor", async () => {
    const announce = vi.fn((_: Announcement) => Promise.resolve());

    await updateVideoFeedbackDescription(
      { ...byReviewer, description: "The title overlaps the logo" },
      fakeDb("The title overlaps"),
      announce,
    );

    expect(announce).toHaveBeenCalledExactlyOnceWith({
      feedbackId: "feedback_1",
      changedBy: { kind: "reviewer", reviewerId: "reviewer_1", name: "Dana" },
      changes: { description: true },
    });
  });

  it("announces nothing when the same text is saved again", async () => {
    const announce = vi.fn((_: Announcement) => Promise.resolve());

    await updateVideoFeedbackDescription(
      { ...byReviewer, description: "The title overlaps" },
      fakeDb("The title overlaps"),
      announce,
    );

    expect(announce).not.toHaveBeenCalled();
  });

  it("answers the edit when the announcement fails", async () => {
    const result = await updateVideoFeedbackDescription(
      { ...byReviewer, description: "The title overlaps the logo" },
      fakeDb("The title overlaps"),
      () => Promise.reject(new Error("Inngest is down")),
    );

    expect(result).toMatchObject({
      id: "feedback_1",
      comment: "The title overlaps the logo",
    });
  });
});
