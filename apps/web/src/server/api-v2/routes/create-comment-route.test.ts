import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  commentRows,
  fakeCommentTable,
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
      expect(inngestSend).not.toHaveBeenCalled();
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
        expect(inngestSend).not.toHaveBeenCalled();
      },
    );

    it("answers 201 with notified_at: null when the event cannot be sent", async () => {
      inngestSend.mockRejectedValueOnce(new Error("Inngest is down"));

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
});
