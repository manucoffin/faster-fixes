import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  fakeReviewerTable,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  projectRow,
  resetApiV2Doubles,
  reviewerRow,
  seedApiToken,
  seedProjects,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

// The storage double: records the keys freed.
const { deleteStorageObjects } = vi.hoisted(() => ({
  deleteStorageObjects: vi.fn(async () => ({ errors: [] })),
}));
vi.mock("@/server/storage/objects", () => ({ deleteStorageObjects }));

const { apiV2App } = await import("../app");

const BOTH_SCOPES = ["reviewers:write", "feedbacks:write"];

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

function remove(id: string) {
  return apiV2App.request(
    apiV2Request(`/reviewers/${id}`, { method: "DELETE" }),
  );
}

let stored: ReturnType<typeof fakeReviewerTable>;

const ids = () => stored.map((row) => row.id);

beforeEach(() => {
  resetApiV2Doubles();
  deleteStorageObjects.mockClear();
  seedProjects([projectRow(PROJECT_ID), projectRow(OTHER_PROJECT_ID)]);
  stored = fakeReviewerTable([
    reviewerRow("reviewer_dana", { email: "dana@client.com" }),
    reviewerRow("reviewer_other", { projectId: OTHER_PROJECT_ID }),
    reviewerRow("reviewer_elsewhere", { projectId: "project_of_another_org" }),
  ]);
  seedToken(BOTH_SCOPES);
});

describe("DELETE /api/v2/reviewers/{id}", () => {
  it("deletes an active Reviewer and answers 204 with no body", async () => {
    const response = await remove("reviewer_dana");

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(ids()).not.toContain("reviewer_dana");
  });

  it("answers 404 to a second call", async () => {
    await remove("reviewer_dana");
    const response = await remove("reviewer_dana");

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ status: 404 });
  });

  it.each([[["reviewers:write"]], [["feedbacks:write"]]])(
    "answers 403 insufficient_scope naming both scopes with only %j, and deletes nothing",
    async (scopes) => {
      seedToken(scopes);

      const response = await remove("reviewer_dana");
      const body = (await response.json()) as {
        code: string;
        detail: string;
      };

      expect(response.status).toBe(403);
      expect(body.code).toBe("insufficient_scope");
      expect(body.detail).toContain("`reviewers:write`");
      expect(body.detail).toContain("`feedbacks:write`");
      expect(ids()).toContain("reviewer_dana");
      expect(apiV2Prisma.reviewer.delete).not.toHaveBeenCalled();
    },
  );

  it("frees the Screenshots, the Recordings with their audio and the Attachments of the Reviewer's Feedback", async () => {
    apiV2Prisma.feedback.findMany.mockImplementation(
      async ({ where }: { where: { reviewerId?: string } }) =>
        where.reviewerId === "reviewer_dana"
          ? [
              {
                id: "feedback_1",
                screenshotId: "asset_shot",
                recordingId: "asset_events",
                audioSegments: [{ assetId: "asset_audio" }],
                joinedAudioId: "asset_joined",
              },
            ]
          : [],
    );
    apiV2Prisma.asset.findMany.mockImplementation(
      async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in.map((id) => ({ id, key: `key/${id}` })),
    );

    const response = await remove("reviewer_dana");

    expect(response.status).toBe(204);
    expect(apiV2Prisma.feedback.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { reviewerId: "reviewer_dana" } }),
    );
    expect(deleteStorageObjects).toHaveBeenCalledWith([
      "key/asset_shot",
      "key/asset_events",
      "key/asset_audio",
      "key/asset_joined",
    ]);
  });

  it("stops the Webhook deliveries about the deleted Feedback and publishes no Webhook event", async () => {
    apiV2Prisma.feedback.findMany.mockResolvedValue([
      {
        id: "feedback_1",
        screenshotId: null,
        recordingId: null,
        audioSegments: [],
        joinedAudioId: null,
      },
    ]);

    // The double holds no way to store a Webhook event, so publishing one
    // would fail the request.
    const response = await remove("reviewer_dana");

    expect(response.status).toBe(204);
    expect(apiV2Prisma.webhookDelivery.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ stopReason: "payload_deleted" }),
      }),
    );
    expect(apiV2Prisma.webhookEventSnapshot.deleteMany).toHaveBeenCalled();
  });

  it("answers 404 for a Reviewer outside the token's Project coverage, and deletes nothing", async () => {
    seedToken(BOTH_SCOPES, [PROJECT_ID]);

    const response = await remove("reviewer_other");

    expect(response.status).toBe(404);
    expect(ids()).toContain("reviewer_other");
  });

  it("answers 404 for a Reviewer of another Organization", async () => {
    const response = await remove("reviewer_elsewhere");

    expect(response.status).toBe(404);
    expect(ids()).toContain("reviewer_elsewhere");
  });
});
