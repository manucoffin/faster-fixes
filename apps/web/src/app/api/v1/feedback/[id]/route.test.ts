/**
 * Characterization tests: they pin what an installed widget observes today
 * (status, JSON body, headers) on `PUT` and `DELETE /api/v1/feedback/:id`, so
 * the step 5 move to services behind the route boundary can be proven
 * byte-compatible. They assert on responses only, never on how the handler
 * reaches them.
 *
 * A test here that has to change is a broken contract, not a test to update:
 * widgets already installed on customer sites cannot be forced to update.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  EXTRA_ORIGIN,
  EXTRA_ORIGIN_HOST,
  blockRateLimit,
  deleteObjectsDouble,
  FEEDBACK_ID,
  feedbackRow,
  attachmentRow,
  attachmentTable,
  ORGANIZATION_ID,
  OTHER_REVIEWER_ID,
  PROJECT_ID,
  projectRow,
  resetWidgetApiDoubles,
  REVIEWER_ID,
  REVIEWER_NAME,
  STORAGE_BUCKET,
  widgetApiPrisma,
  widgetRequest,
} from "../_helpers/widget-api-test-doubles";

vi.mock("@workspace/db", async () => {
  const { widgetApiPrisma } =
    await import("../_helpers/widget-api-test-doubles");
  return { prisma: widgetApiPrisma };
});

vi.mock("@/server/storage", async () => {
  const { deleteObjectsDouble } =
    await import("../_helpers/widget-api-test-doubles");
  return {
    s3Client: {},
    createStorage: () => ({ deleteMany: deleteObjectsDouble }),
  };
});

const deleteAssetDouble = vi.fn();
vi.mock("@/server/storage/delete-asset", () => ({
  deleteAsset: deleteAssetDouble,
}));

const { DELETE, PUT } = await import("./route");

const ROUTE_URL = `https://app.test/api/v1/feedback/${FEEDBACK_ID}`;

const UPDATED_AT = new Date("2026-01-02T03:04:05.000Z");

const NEW_COMMENT = "The submit button does nothing on Safari";

const routeParams = { params: Promise.resolve({ id: FEEDBACK_ID }) };

function editRequest(
  body: BodyInit = JSON.stringify({ comment: NEW_COMMENT }),
) {
  return widgetRequest(ROUTE_URL, {
    method: "PUT",
    body,
    headers: { "content-type": "application/json" },
  });
}

function deleteRequest() {
  return widgetRequest(ROUTE_URL, { method: "DELETE" });
}

beforeEach(() => {
  resetWidgetApiDoubles();
  widgetApiPrisma.feedback.update.mockResolvedValue({
    id: FEEDBACK_ID,
    description: NEW_COMMENT,
    updatedAt: UPDATED_AT,
  });
  widgetApiPrisma.feedback.delete.mockResolvedValue(
    feedbackRow({ audioSegments: [] }),
  );
});

describe("PUT /api/v1/feedback/:id", () => {
  it("refuses an unknown project identifier", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(null);

    const response = await PUT(editRequest(), routeParams);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(widgetApiPrisma.feedback.update).not.toHaveBeenCalled();
  });

  it("refuses a request with no project identifier at all", async () => {
    const request = widgetRequest(ROUTE_URL, {
      method: "PUT",
      apiKey: null,
      body: JSON.stringify({ comment: NEW_COMMENT }),
      headers: { "content-type": "application/json" },
    });

    const response = await PUT(request, routeParams);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
  });

  it("refuses an origin outside the project's registered domain", async () => {
    const request = widgetRequest(ROUTE_URL, {
      method: "PUT",
      origin: "https://evil.test",
      body: JSON.stringify({ comment: NEW_COMMENT }),
      headers: { "content-type": "application/json" },
    });

    const response = await PUT(request, routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("accepts an Extra origin of the Project", async () => {
    const request = widgetRequest(ROUTE_URL, {
      method: "PUT",
      origin: EXTRA_ORIGIN,
      body: JSON.stringify({ comment: NEW_COMMENT }),
      headers: { "content-type": "application/json" },
    });

    const response = await PUT(request, routeParams);

    expect(response.status).toBe(200);
  });

  it("refuses a subdomain of an Extra origin, which is not implied", async () => {
    const request = widgetRequest(ROUTE_URL, {
      method: "PUT",
      origin: `https://pr-1.${EXTRA_ORIGIN_HOST}`,
      body: JSON.stringify({ comment: NEW_COMMENT }),
      headers: { "content-type": "application/json" },
    });

    const response = await PUT(request, routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("refuses an invalid reviewer token on an Extra origin", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);
    const request = widgetRequest(ROUTE_URL, {
      method: "PUT",
      origin: EXTRA_ORIGIN,
      body: JSON.stringify({ comment: NEW_COMMENT }),
      headers: { "content-type": "application/json" },
    });

    const response = await PUT(request, routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses a request without a reviewer token on an Extra origin", async () => {
    const request = widgetRequest(ROUTE_URL, {
      method: "PUT",
      origin: EXTRA_ORIGIN,
      reviewerToken: null,
      body: JSON.stringify({ comment: NEW_COMMENT }),
      headers: { "content-type": "application/json" },
    });

    const response = await PUT(request, routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses an invalid reviewer token", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);

    const response = await PUT(editRequest(), routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
    expect(widgetApiPrisma.feedback.update).not.toHaveBeenCalled();
  });

  it("refuses a rate limited editor", async () => {
    blockRateLimit();

    const response = await PUT(editRequest(), routeParams);

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({
      error: "Rate limit exceeded. Try again later.",
    });
  });

  it("answers not found for a feedback outside the project", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(null);

    const response = await PUT(editRequest(), routeParams);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "Feedback not found",
    });
    expect(widgetApiPrisma.feedback.findFirst).toHaveBeenCalledWith({
      where: { id: FEEDBACK_ID, projectId: PROJECT_ID },
    });
    expect(widgetApiPrisma.feedback.update).not.toHaveBeenCalled();
  });

  // The existence check runs before the body is read, so an unknown feedback
  // with a broken body answers 404 rather than 400.
  it("prefers not found over an unreadable body", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(null);

    const response = await PUT(editRequest("{"), routeParams);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "Feedback not found",
    });
  });

  it("rejects a body that is not readable as JSON", async () => {
    const response = await PUT(editRequest("{"), routeParams);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid JSON body",
    });
    expect(widgetApiPrisma.feedback.update).not.toHaveBeenCalled();
  });

  it("rejects a payload that does not match the schema", async () => {
    const response = await PUT(
      editRequest(JSON.stringify({ comment: "   " })),
      routeParams,
    );

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      error: "Validation failed",
      details: {
        formErrors: [],
        fieldErrors: { comment: [expect.any(String)] },
      },
    });
    expect(widgetApiPrisma.feedback.update).not.toHaveBeenCalled();
  });

  it("refuses an empty comment for a Feedback about a Selection", async () => {
    const response = await PUT(
      editRequest(JSON.stringify({ comment: "" })),
      routeParams,
    );

    expect(response.status).toBe(422);
    expect(widgetApiPrisma.feedback.update).not.toHaveBeenCalled();
  });

  it("refuses an empty comment for a Feedback with an automatic Recording", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(
      feedbackRow({ recordingForm: "automatic" }),
    );

    const response = await PUT(
      editRequest(JSON.stringify({ comment: "  " })),
      routeParams,
    );

    expect(response.status).toBe(422);
    expect(widgetApiPrisma.feedback.update).not.toHaveBeenCalled();
  });

  it("clears the note of a Feedback about a narrated Recording", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(
      feedbackRow({ recordingForm: "narrated" }),
    );
    widgetApiPrisma.feedback.update.mockResolvedValue({
      id: FEEDBACK_ID,
      description: "",
      updatedAt: UPDATED_AT,
    });

    const response = await PUT(
      editRequest(JSON.stringify({ comment: "  " })),
      routeParams,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      id: FEEDBACK_ID,
      comment: "",
      updatedAt: UPDATED_AT.toISOString(),
    });
    expect(widgetApiPrisma.feedback.update).toHaveBeenCalledWith({
      where: { id: FEEDBACK_ID },
      data: { description: "" },
    });
  });

  it("still refuses a missing comment for a Feedback about a narrated Recording", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(
      feedbackRow({ recordingForm: "narrated" }),
    );

    const response = await PUT(editRequest(JSON.stringify({})), routeParams);

    expect(response.status).toBe(422);
    expect(widgetApiPrisma.feedback.update).not.toHaveBeenCalled();
  });

  it("edits the comment and answers with the updated feedback", async () => {
    const response = await PUT(editRequest(), routeParams);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      id: FEEDBACK_ID,
      comment: NEW_COMMENT,
      updatedAt: UPDATED_AT.toISOString(),
    });
    expect(widgetApiPrisma.feedback.update).toHaveBeenCalledWith({
      where: { id: FEEDBACK_ID },
      data: { description: NEW_COMMENT },
    });
  });

  it("ignores Custom metadata sent alongside the comment", async () => {
    const response = await PUT(
      editRequest(
        JSON.stringify({
          comment: NEW_COMMENT,
          customMetadata: { userId: "user_42" },
        }),
      ),
      routeParams,
    );

    expect(response.status).toBe(200);
    expect(widgetApiPrisma.feedback.update).toHaveBeenCalledWith({
      where: { id: FEEDBACK_ID },
      data: { description: NEW_COMMENT },
    });
  });

  it("records the edit with the Reviewer of the token as Actor", async () => {
    await PUT(editRequest(), routeParams);

    expect(widgetApiPrisma.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        feedbackId: FEEDBACK_ID,
        type: "feedback.description_edited",
        data: {},
        actorKind: "reviewer",
        actorReviewerId: REVIEWER_ID,
        actorName: REVIEWER_NAME,
      }),
    });
  });

  it("records nothing when the Description is sent unchanged", async () => {
    widgetApiPrisma.feedback.findUnique.mockResolvedValue(
      feedbackRow({ description: NEW_COMMENT }),
    );

    const response = await PUT(editRequest(), routeParams);

    expect(response.status).toBe(200);
    expect(widgetApiPrisma.activityEntry.create).not.toHaveBeenCalled();
  });

  it("edits a feedback the reviewer of the token submitted", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(
      feedbackRow({ reviewerId: REVIEWER_ID }),
    );

    const response = await PUT(editRequest(), routeParams);

    expect(response.status).toBe(200);
    expect(widgetApiPrisma.feedback.update).toHaveBeenCalled();
  });

  it("refuses to edit a feedback submitted by another reviewer of the project", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(
      feedbackRow({ reviewerId: "reviewer_2" }),
    );

    const response = await PUT(editRequest(), routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Feedback belongs to another reviewer",
    });
    expect(widgetApiPrisma.feedback.update).not.toHaveBeenCalled();
    expect(widgetApiPrisma.activityEntry.create).not.toHaveBeenCalled();
  });

  describe("removing Attachments", () => {
    function storeFeedbackAttachment(id: string, filename: string) {
      attachmentTable.set(
        id,
        attachmentRow({
          id,
          filename,
          feedbackId: FEEDBACK_ID,
          assetId: `asset_${id}`,
        }),
      );
    }

    function removeRequest(removeAttachments: unknown) {
      return editRequest(
        JSON.stringify({ comment: NEW_COMMENT, removeAttachments }),
      );
    }

    it("removes an Attachment of the Reviewer's own Feedback and frees its file", async () => {
      vi.stubEnv("STORAGE_BUCKET_NAME", STORAGE_BUCKET);
      storeFeedbackAttachment("attachment_1", "brief.pdf");
      storeFeedbackAttachment("attachment_2", "logo.png");

      const response = await PUT(removeRequest(["attachment_1"]), routeParams);

      expect(response.status).toBe(200);
      expect([...attachmentTable.keys()]).toEqual(["attachment_2"]);
      expect(deleteObjectsDouble).toHaveBeenCalledWith(STORAGE_BUCKET, [
        `attachments/${ORGANIZATION_ID}/attachment_1/file`,
      ]);
      expect(widgetApiPrisma.asset.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ["asset_attachment_1"] } },
      });
      vi.unstubAllEnvs();
    });

    it("records each removal with the Reviewer of the token as Actor", async () => {
      storeFeedbackAttachment("attachment_1", "brief.pdf");
      storeFeedbackAttachment("attachment_2", "logo.png");

      await PUT(removeRequest(["attachment_1", "attachment_2"]), routeParams);

      expect(widgetApiPrisma.activityEntry.createMany).toHaveBeenCalledWith({
        data: ["brief.pdf", "logo.png"].map((filename): unknown =>
          expect.objectContaining({
            feedbackId: FEEDBACK_ID,
            type: "feedback.attachment_removed",
            data: { filename, parent: "feedback" },
            actorKind: "reviewer",
            actorReviewerId: REVIEWER_ID,
            actorName: REVIEWER_NAME,
          }),
        ),
      });
    });

    it("refuses another Reviewer's removal and keeps the Attachment", async () => {
      widgetApiPrisma.feedback.findFirst.mockResolvedValue(
        feedbackRow({ reviewerId: OTHER_REVIEWER_ID }),
      );
      storeFeedbackAttachment("attachment_1", "brief.pdf");

      const response = await PUT(removeRequest(["attachment_1"]), routeParams);

      expect(response.status).toBe(403);
      expect(attachmentTable.has("attachment_1")).toBe(true);
      expect(widgetApiPrisma.activityEntry.createMany).not.toHaveBeenCalled();
    });

    it("refuses an id that is not an Attachment of this Feedback and removes nothing", async () => {
      storeFeedbackAttachment("attachment_1", "brief.pdf");
      attachmentTable.set(
        "attachment_9",
        attachmentRow({ id: "attachment_9", feedbackId: "feedback_9" }),
      );

      const response = await PUT(
        removeRequest(["attachment_1", "attachment_9"]),
        routeParams,
      );

      expect(response.status).toBe(400);
      expect(attachmentTable.has("attachment_1")).toBe(true);
      expect(attachmentTable.has("attachment_9")).toBe(true);
      expect(widgetApiPrisma.feedback.update).not.toHaveBeenCalled();
    });

    it("rejects more ids than a Feedback can hold", async () => {
      const response = await PUT(
        removeRequest(["a", "b", "c", "d", "e", "f"]),
        routeParams,
      );

      expect(response.status).toBe(422);
    });

    it("edits as before when nothing is removed", async () => {
      storeFeedbackAttachment("attachment_1", "brief.pdf");

      const response = await PUT(editRequest(), routeParams);

      expect(response.status).toBe(200);
      expect(attachmentTable.has("attachment_1")).toBe(true);
      expect(widgetApiPrisma.activityEntry.createMany).not.toHaveBeenCalled();
    });
  });

  it("accepts a localhost origin so the widget can be tested before deploy", async () => {
    const request = widgetRequest(ROUTE_URL, {
      method: "PUT",
      origin: "http://localhost:3000",
      body: JSON.stringify({ comment: NEW_COMMENT }),
      headers: { "content-type": "application/json" },
    });

    const response = await PUT(request, routeParams);

    expect(response.status).toBe(200);
  });
});

describe("DELETE /api/v1/feedback/:id", () => {
  it("refuses an unknown project identifier", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(null);

    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(widgetApiPrisma.feedback.delete).not.toHaveBeenCalled();
  });

  it("refuses an origin outside the project's registered domain", async () => {
    const request = widgetRequest(ROUTE_URL, {
      method: "DELETE",
      origin: "https://client.test.evil.test",
    });

    const response = await DELETE(request, routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("accepts an Extra origin of the Project", async () => {
    const request = widgetRequest(ROUTE_URL, {
      method: "DELETE",
      origin: EXTRA_ORIGIN,
    });

    const response = await DELETE(request, routeParams);

    expect(response.status).toBe(204);
  });

  it("refuses a subdomain of an Extra origin, which is not implied", async () => {
    const request = widgetRequest(ROUTE_URL, {
      method: "DELETE",
      origin: `https://pr-1.${EXTRA_ORIGIN_HOST}`,
    });

    const response = await DELETE(request, routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("refuses an invalid reviewer token on an Extra origin", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);
    const request = widgetRequest(ROUTE_URL, {
      method: "DELETE",
      origin: EXTRA_ORIGIN,
    });

    const response = await DELETE(request, routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses a request without a reviewer token on an Extra origin", async () => {
    const request = widgetRequest(ROUTE_URL, {
      method: "DELETE",
      origin: EXTRA_ORIGIN,
      reviewerToken: null,
    });

    const response = await DELETE(request, routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses a request with no origin and no referer", async () => {
    const request = widgetRequest(ROUTE_URL, {
      method: "DELETE",
      origin: null,
    });

    const response = await DELETE(request, routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("refuses an invalid reviewer token", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);

    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
    expect(widgetApiPrisma.feedback.delete).not.toHaveBeenCalled();
  });

  it("refuses a rate limited deleter", async () => {
    blockRateLimit();

    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({
      error: "Rate limit exceeded. Try again later.",
    });
  });

  it("answers not found for a feedback outside the project", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(null);

    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "Feedback not found",
    });
    expect(widgetApiPrisma.feedback.delete).not.toHaveBeenCalled();
  });

  it("deletes the feedback and answers with an empty no content response", async () => {
    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(204);
    await expect(response.text()).resolves.toBe("");
    expect(response.headers.get("content-type")).toBeNull();
    expect(widgetApiPrisma.feedback.delete).toHaveBeenCalledWith({
      where: { id: FEEDBACK_ID },
      include: { audioSegments: { select: { assetId: true } } },
    });
    expect(deleteAssetDouble).not.toHaveBeenCalled();
  });

  it("frees the screenshot and the Recording of the deleted feedback", async () => {
    widgetApiPrisma.feedback.delete.mockResolvedValue(
      feedbackRow({
        screenshotId: "asset_1",
        recordingId: "recording_1",
        audioSegments: [],
      }),
    );

    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(204);
    expect(deleteAssetDouble).toHaveBeenCalledWith("asset_1");
    expect(deleteAssetDouble).toHaveBeenCalledWith("recording_1");
  });

  it("frees the events and every audio segment of a narrated Recording", async () => {
    widgetApiPrisma.feedback.delete.mockResolvedValue(
      feedbackRow({
        description: "",
        recordingId: "events_1",
        audioSegments: [{ assetId: "audio_1" }, { assetId: "audio_2" }],
      }),
    );

    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(204);
    expect(deleteAssetDouble.mock.calls).toEqual([
      ["events_1"],
      ["audio_1"],
      ["audio_2"],
    ]);
  });

  it("frees the events and the joined audio of a narrated Recording", async () => {
    widgetApiPrisma.feedback.delete.mockResolvedValue(
      feedbackRow({
        description: "",
        recordingId: "events_1",
        audioSegments: [],
        joinedAudioId: "joined_1",
      }),
    );

    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(204);
    expect(deleteAssetDouble.mock.calls).toEqual([["events_1"], ["joined_1"]]);
  });

  it("frees the files of the Attachments of the feedback and of its Comments", async () => {
    const attachments = [
      {
        id: "attachment_1",
        organizationId: ORGANIZATION_ID,
        assetId: "asset_a1",
      },
      {
        id: "attachment_2",
        organizationId: ORGANIZATION_ID,
        assetId: "asset_a2",
      },
    ];
    vi.stubEnv("STORAGE_BUCKET_NAME", STORAGE_BUCKET);
    // The Attachments as read before the deletion, then gone with it.
    widgetApiPrisma.attachment.findMany
      .mockResolvedValueOnce(attachments)
      .mockResolvedValueOnce([]);

    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(204);
    expect(widgetApiPrisma.attachment.findMany).toHaveBeenNthCalledWith(1, {
      where: {
        OR: [
          { feedback: { id: FEEDBACK_ID } },
          { comment: { feedback: { id: FEEDBACK_ID } } },
        ],
      },
      select: { id: true, organizationId: true, assetId: true },
    });
    expect(deleteObjectsDouble).toHaveBeenCalledWith(STORAGE_BUCKET, [
      `attachments/${ORGANIZATION_ID}/attachment_1/file`,
      `attachments/${ORGANIZATION_ID}/attachment_2/file`,
    ]);
    expect(widgetApiPrisma.asset.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["asset_a1", "asset_a2"] } },
    });
    vi.unstubAllEnvs();
  });

  it("deletes a feedback the reviewer of the token submitted", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(
      feedbackRow({ reviewerId: REVIEWER_ID }),
    );

    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(204);
    expect(widgetApiPrisma.feedback.delete).toHaveBeenCalled();
  });

  it("refuses to delete a feedback submitted by another reviewer of the project", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(
      feedbackRow({ reviewerId: "reviewer_2" }),
    );

    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Feedback belongs to another reviewer",
    });
    expect(widgetApiPrisma.feedback.delete).not.toHaveBeenCalled();
    expect(deleteAssetDouble).not.toHaveBeenCalled();
  });
});

describe("with Shared review off", () => {
  beforeEach(() => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(
      projectRow({ sharedReview: false }),
    );
  });

  it("answers an edit of another Reviewer's Feedback as an unknown id", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(
      feedbackRow({ reviewerId: OTHER_REVIEWER_ID }),
    );

    const response = await PUT(editRequest(), routeParams);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "Feedback not found",
    });
    expect(widgetApiPrisma.feedback.update).not.toHaveBeenCalled();
  });

  it("answers a delete of another Reviewer's Feedback as an unknown id", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(
      feedbackRow({ reviewerId: OTHER_REVIEWER_ID }),
    );

    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "Feedback not found",
    });
    expect(widgetApiPrisma.feedback.delete).not.toHaveBeenCalled();
  });

  it("answers an imported Feedback as an unknown id, even under the Reviewer's name", async () => {
    widgetApiPrisma.feedback.findFirst.mockResolvedValue(
      feedbackRow({ reviewerId: REVIEWER_ID, origin: "import" }),
    );

    const response = await DELETE(deleteRequest(), routeParams);

    expect(response.status).toBe(404);
    expect(widgetApiPrisma.feedback.delete).not.toHaveBeenCalled();
  });

  it("still lets the Reviewer edit and delete their own Feedback", async () => {
    const edited = await PUT(editRequest(), routeParams);
    const deleted = await DELETE(deleteRequest(), routeParams);

    expect(edited.status).toBe(200);
    expect(deleted.status).toBe(204);
  });
});
