import { describe, expect, it, vi } from "vitest";

import { updateFeedback } from "./update-feedback";

type FakeDb = NonNullable<Parameters<typeof updateFeedback>[1]>;
type Announcement = Parameters<
  NonNullable<Parameters<typeof updateFeedback>[2]>
>[0];

const attachment = {
  id: "attachment_1",
  organizationId: "org_1",
  assetId: "asset_1",
  filename: "trace.har",
};

/** A Feedback whose stored Description is `previous`. */
function fakeDb(previous: string) {
  const db = {
    feedback: {
      findUnique: vi.fn().mockResolvedValue({ description: previous }),
      update: vi.fn(({ data }: { data: { description: string } }) =>
        Promise.resolve({
          id: "feedback_1",
          description: data.description,
          updatedAt: new Date("2026-12-16T10:00:00.000Z"),
        }),
      ),
    },
    // Found for the removal, then still there when the files are freed, so
    // no test reaches the storage.
    attachment: {
      findMany: vi.fn().mockResolvedValue([attachment]),
      deleteMany: vi.fn(),
    },
    activityEntry: { create: vi.fn(), createMany: vi.fn() },
    $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>) => run(db)),
  };
  return db as unknown as FakeDb;
}

const byReviewer = {
  feedbackId: "feedback_1",
  actor: { kind: "reviewer" as const, reviewerId: "reviewer_1" },
  actorName: "Dana",
};

describe("updateFeedback, from the Widget", () => {
  it("announces an edited Description with the Reviewer as Actor", async () => {
    const announce = vi.fn((_: Announcement) => Promise.resolve());

    await updateFeedback(
      { ...byReviewer, description: "The menu flickers on scroll" },
      fakeDb("The menu flickers"),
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

    await updateFeedback(
      { ...byReviewer, description: "The menu flickers" },
      fakeDb("The menu flickers"),
      announce,
    );

    expect(announce).not.toHaveBeenCalled();
  });

  it("announces nothing for an Attachment removed with the same text", async () => {
    const announce = vi.fn((_: Announcement) => Promise.resolve());

    await updateFeedback(
      {
        ...byReviewer,
        description: "The menu flickers",
        removeAttachmentIds: ["attachment_1"],
      },
      fakeDb("The menu flickers"),
      announce,
    );

    expect(announce).not.toHaveBeenCalled();
  });

  it("announces the Description alone when an Attachment goes in the same edit", async () => {
    const announce = vi.fn((_: Announcement) => Promise.resolve());

    await updateFeedback(
      {
        ...byReviewer,
        description: "The menu flickers on scroll",
        removeAttachmentIds: ["attachment_1"],
      },
      fakeDb("The menu flickers"),
      announce,
    );

    expect(announce).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ changes: { description: true } }),
    );
  });

  it("answers the edit when the announcement fails", async () => {
    const result = await updateFeedback(
      { ...byReviewer, description: "The menu flickers on scroll" },
      fakeDb("The menu flickers"),
      () => Promise.reject(new Error("Inngest is down")),
    );

    expect(result).toEqual({
      id: "feedback_1",
      comment: "The menu flickers on scroll",
      updatedAt: new Date("2026-12-16T10:00:00.000Z"),
    });
  });
});
