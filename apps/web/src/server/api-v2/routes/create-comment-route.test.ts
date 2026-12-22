import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiTokenRow,
  attachmentRows,
  apiV2Prisma,
  apiV2Request,
  commentRows,
  fakeCommentTable,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const inngestSend = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

function sentEventNames() {
  return inngestSend.mock.calls.map(
    (call) => (call[0] as { name: string }).name,
  );
}

// The storage double: a signed read names its key and its download.
vi.mock("@/server/storage/objects", () => ({
  getStorageObjectUrl: (
    { key }: { key: string },
    expiresIn: number,
    options: { download: { filename: string; contentType: string } },
  ) =>
    Promise.resolve(
      `https://storage.test/${key}?expires=${expiresIn}&name=${options.download.filename}&type=${options.download.contentType}`,
    ),
}));

const { apiV2App } = await import("../app");

const FEEDBACK_ID = "feedback_1";
const OTHER_PROJECT_FEEDBACK_ID = "feedback_2";

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

function post(
  body: unknown,
  {
    feedbackId = FEEDBACK_ID,
    headers,
  }: { feedbackId?: string; headers?: Record<string, string> } = {},
) {
  return apiV2App.request(
    apiV2Request(`/feedbacks/${feedbackId}/comments`, {
      method: "POST",
      body,
      headers,
    }),
  );
}

type ResponseBody = Record<string, unknown> & { code: string; detail: string };

beforeEach(() => {
  resetApiV2Doubles();
  inngestSend.mockClear();
  fakeCommentTable({
    [FEEDBACK_ID]: PROJECT_ID,
    [OTHER_PROJECT_FEEDBACK_ID]: OTHER_PROJECT_ID,
  });
  apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "Release bot" });
  seedToken(["comments:write"]);
});

describe("POST /api/v2/feedbacks/{id}/comments", () => {
  it("creates an Internal note by default, authored by the calling token, with a Location", async () => {
    const response = await post({ body: "Fixed in `save.ts`." });

    expect(response.status).toBe(201);
    const comment = (await response.json()) as ResponseBody;
    expect(comment).toMatchObject({
      feedback_id: FEEDBACK_ID,
      visibility: "internal",
      body: "Fixed in `save.ts`.",
      author: { type: "api", token: { id: API_TOKEN_ID, name: "Release bot" } },
      edited_at: null,
    });
    expect(response.headers.get("Location")).toBe(
      `/api/v2/feedbacks/${FEEDBACK_ID}/comments/${String(comment.id)}`,
    );
    expect(commentRows).toHaveLength(1);
  });

  it("creates a Reply when the token holds `comments:reply` too", async () => {
    seedToken(["comments:write", "comments:reply"]);

    const response = await post({
      body: "Could you share your browser version?",
      visibility: "reviewer",
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ visibility: "reviewer" });
    expect(inngestSend).toHaveBeenCalledWith({
      name: "reviewer/notification.requested",
      data: { reviewerId: "reviewer_1", feedbackId: FEEDBACK_ID },
    });
  });

  describe("notify and notified_at", () => {
    beforeEach(() => seedToken(["comments:write", "comments:reply"]));

    it("answers a Reply with notified_at: null while its email is pending", async () => {
      const response = await post({
        body: "Deployed.",
        visibility: "reviewer",
      });

      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({ notified_at: null });
      expect(commentRows[0]?.notificationPending).toBe(true);
    });

    it("keeps a Reply created with notify: false silent: nothing pending, no window", async () => {
      const response = await post({
        body: "Imported from the old thread.",
        visibility: "reviewer",
        notify: false,
      });

      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({
        visibility: "reviewer",
        notified_at: null,
      });
      expect(commentRows[0]?.notificationPending).toBe(false);
      // Announced for Webhook endpoints, and no Reviewer notification.
      expect(sentEventNames()).toEqual(["comment/created"]);
    });

    it.each([true, false])(
      "accepts notify: %s on an Internal note and changes nothing",
      async (notify) => {
        const response = await post({ body: "Noted.", notify });

        expect(response.status).toBe(201);
        expect(await response.json()).toMatchObject({
          visibility: "internal",
          notified_at: null,
        });
        expect(commentRows[0]?.notificationPending).toBe(false);
        // Announced for Webhook endpoints, and no Reviewer notification.
        expect(sentEventNames()).toEqual(["comment/created"]);
      },
    );

    it("answers 201 with notified_at: null when the events cannot be sent", async () => {
      // The Comment's announcement, then the Reviewer notification's window.
      inngestSend
        .mockRejectedValueOnce(new Error("Inngest is down"))
        .mockRejectedValueOnce(new Error("Inngest is down"));

      const response = await post({
        body: "Deployed.",
        visibility: "reviewer",
      });

      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({ notified_at: null });
    });
  });

  it("refuses a Reply without `comments:reply` and stores nothing, not even an Internal note", async () => {
    const response = await post({
      body: "Could you share your browser version?",
      visibility: "reviewer",
    });

    expect(response.status).toBe(403);
    const problem = (await response.json()) as ResponseBody;
    expect(problem.code).toBe("insufficient_scope");
    expect(problem.detail).toContain("`comments:reply`");
    expect(commentRows).toHaveLength(0);
  });

  it("refuses a token without `comments:write`, even holding `comments:reply`", async () => {
    seedToken(["comments:read", "comments:reply"]);

    const response = await post({ body: "Hello." });

    expect(response.status).toBe(403);
    expect(commentRows).toHaveLength(0);
  });

  it.each([
    ["a blank body", { body: "   " }],
    ["an empty body", { body: "" }],
    ["a body over 10,000 characters", { body: "a".repeat(10_001) }],
    ["an unknown field", { body: "Hello.", silent: true }],
    ["a `notify` that is not a boolean", { body: "Hello.", notify: "no" }],
    ["an unknown visibility", { body: "Hello.", visibility: "public" }],
  ])("answers 400 for %s", async (_case, body) => {
    const response = await post(body);

    expect(response.status).toBe(400);
    expect(commentRows).toHaveLength(0);
  });

  it.each([
    ["an unknown Feedback", "feedback_missing", undefined],
    [
      "a Feedback of a Project the token does not cover",
      OTHER_PROJECT_FEEDBACK_ID,
      [PROJECT_ID],
    ],
  ])("answers 404 for %s", async (_case, feedbackId, chosenProjectIds) => {
    seedToken(["comments:write"], chosenProjectIds);

    const response = await post({ body: "Hello." }, { feedbackId });

    expect(response.status).toBe(404);
    expect(commentRows).toHaveLength(0);
  });

  it("replays the first response for a repeated `Idempotency-Key` and creates nothing more", async () => {
    const headers = { "Idempotency-Key": "retry-1" };

    const first = await post({ body: "Deployed." }, { headers });
    const second = await post({ body: "Deployed." }, { headers });

    expect(second.status).toBe(201);
    expect(second.headers.get("Idempotent-Replayed")).toBe("true");
    expect(second.headers.get("Location")).toBe(first.headers.get("Location"));
    expect(await second.json()).toEqual(await first.json());
    expect(commentRows).toHaveLength(1);
  });

  describe("attachments", () => {
    /** A ready Attachment the calling token uploaded, unless overridden. */
    function uploaded(id: string, overrides: Record<string, unknown> = {}) {
      attachmentRows.push({
        id,
        organizationId: ORGANIZATION_ID,
        filename: `${id}.pdf`,
        contentType: "application/pdf",
        size: 1200,
        state: "ready",
        feedbackId: null,
        commentId: null,
        comment: null,
        createdAt: new Date("2026-12-15T10:00:00.000Z"),
        updatedAt: new Date("2026-12-15T10:00:04.000Z"),
        uploaderKind: "api",
        uploaderTokenId: API_TOKEN_ID,
        uploaderUserId: null,
        uploaderReviewerId: null,
        ...overrides,
      });
    }

    async function problemOf(response: Response) {
      return (await response.json()) as {
        code: string;
        errors: { pointer: string; code: string }[];
      };
    }

    it("creates a Comment with its Attachments, each with a signed download for 5 minutes", async () => {
      uploaded("attachment_1");
      uploaded("attachment_2", {
        filename: "shot.png",
        contentType: "image/png",
      });

      const before = Date.now();
      const response = await post({
        body: "The test report.",
        attachments: ["attachment_1", "attachment_2"],
      });

      expect(response.status).toBe(201);
      const comment = (await response.json()) as {
        id: string;
        attachments: Record<string, unknown>[];
      };
      expect(comment.attachments).toEqual([
        {
          id: "attachment_1",
          filename: "attachment_1.pdf",
          content_type: "application/pdf",
          size: 1200,
          status: "ready",
          feedback_id: FEEDBACK_ID,
          comment_id: comment.id,
          url: `https://storage.test/attachments/${ORGANIZATION_ID}/attachment_1/file?expires=300&name=attachment_1.pdf&type=application/pdf`,
          url_expires_at: expect.any(String) as unknown,
          created_at: "2026-12-15T10:00:00.000Z",
          updated_at: expect.any(String) as unknown,
        },
        expect.objectContaining({
          id: "attachment_2",
          url: expect.stringContaining(
            "name=shot.png&type=image/png",
          ) as unknown,
        }),
      ]);
      const expiresAt = Date.parse(
        String(comment.attachments[0]?.url_expires_at),
      );
      expect(expiresAt - before).toBeGreaterThanOrEqual(300_000);
      expect(expiresAt - Date.now()).toBeLessThanOrEqual(300_000);
    });

    it("creates a Comment made of Attachments alone, its body empty", async () => {
      uploaded("attachment_1");

      const response = await post({ attachments: ["attachment_1"] });

      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({
        body: "",
        attachments: [{ id: "attachment_1" }],
      });
    });

    it("accepts five Attachments and answers 400 on the field for a sixth", async () => {
      const ids = ["a1", "a2", "a3", "a4", "a5", "a6"];
      for (const id of ids) uploaded(id);

      const six = await post({ body: "Files.", attachments: ids });
      expect(six.status).toBe(400);
      expect((await problemOf(six)).errors[0]?.pointer).toBe("#/attachments");
      expect(commentRows).toHaveLength(0);

      const five = await post({ body: "Files.", attachments: ids.slice(0, 5) });
      expect(five.status).toBe(201);
    });

    it.each([
      ["an empty body and no Attachment", { body: "" }],
      ["no body and no Attachment", {}],
      ["a blank body and an empty list", { body: "  ", attachments: [] }],
    ])("still refuses %s", async (_case, body) => {
      const response = await post(body);

      expect(response.status).toBe(400);
      expect((await problemOf(response)).errors[0]?.pointer).toBe("#/body");
      expect(commentRows).toHaveLength(0);
    });

    it.each([
      ["an unknown id", "attachment_missing", {}, "attachment_not_found"],
      [
        "an id another token uploaded",
        "attachment_9",
        { uploaderTokenId: "token_2" },
        "attachment_not_found",
      ],
      [
        "an id a Member uploaded",
        "attachment_9",
        {
          uploaderKind: "user",
          uploaderTokenId: null,
          uploaderUserId: "user_1",
        },
        "attachment_not_found",
      ],
      [
        "an id of another Organization",
        "attachment_9",
        { organizationId: "organization_2" },
        "attachment_not_found",
      ],
      [
        "an id still uploading",
        "attachment_9",
        { state: "uploading" },
        "attachment_not_ready",
      ],
      [
        "an id attached to another Comment",
        "attachment_9",
        { commentId: "comment_other" },
        "attachment_already_attached",
      ],
      [
        "an id attached to a Feedback",
        "attachment_9",
        { feedbackId: "feedback_other" },
        "attachment_already_attached",
      ],
    ])(
      "answers 400 on its pointer for %s, and stores nothing",
      async (_case, id, overrides, code) => {
        uploaded("attachment_1");
        uploaded("attachment_9", overrides);

        const response = await post({
          body: "Files.",
          attachments: ["attachment_1", id],
        });

        expect(response.status).toBe(400);
        const problem = await problemOf(response);
        expect(problem.code).toBe("validation_failed");
        expect(problem.errors).toEqual([
          expect.objectContaining({ pointer: "#/attachments/1", code }),
        ]);
        expect(commentRows).toHaveLength(0);
        expect(attachmentRows[0]?.commentId).toBeNull();
      },
    );

    it("refuses the same id twice in one list", async () => {
      uploaded("attachment_1");

      const response = await post({
        body: "Files.",
        attachments: ["attachment_1", "attachment_1"],
      });

      expect(response.status).toBe(400);
      expect((await problemOf(response)).errors).toEqual([
        expect.objectContaining({
          pointer: "#/attachments/1",
          code: "attachment_already_attached",
        }),
      ]);
      expect(commentRows).toHaveLength(0);
    });

    it("attaches an Attachment once: a second Comment cannot take it", async () => {
      uploaded("attachment_1");
      expect((await post({ attachments: ["attachment_1"] })).status).toBe(201);

      const response = await post({ attachments: ["attachment_1"] });

      expect(response.status).toBe(400);
      expect((await problemOf(response)).errors[0]?.code).toBe(
        "attachment_already_attached",
      );
      expect(commentRows).toHaveLength(1);
    });
  });
});
