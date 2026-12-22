import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";

import {
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  attachmentRows,
  feedbackRow,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  reviewerRow,
  seedApiToken,
  seedApiTokenScopes,
  seedReviewers,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn(async () => "https://assets.example.test/signed"),
}));

vi.mock("@/server/storage/objects", () => ({
  getStorageObjectUrl: ({ key }: { key: string }, expiresIn: number) =>
    Promise.resolve(`https://storage.test/${key}?expires=${expiresIn}`),
}));

// Trackers and Notification channels act on the Inngest event.
const inngestSend = vi.fn();
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

const { apiV2App } = await import("../app");

const FREE_PLAN_FEEDBACK_LIMIT =
  PLAN_LIMITS[SubscriptionPlanName.Free].feedbacks;

type StoredFeedback = Omit<
  ReturnType<typeof feedbackRow>,
  | "status"
  | "origin"
  | "selector"
  | "metadata"
  | "assigneeId"
  | "assignee"
  | "priority"
  | "dueDate"
  | "labels"
> & {
  assigneeId: unknown;
  assignee: unknown;
  priority: unknown;
  dueDate: unknown;
  labels: unknown;
  status: string;
  origin: string;
  selector: string | null;
  metadata: Record<string, unknown> | null;
  activityEntries: unknown;
};

/** The Feedback the fake database holds, written by `create`. */
let stored: StoredFeedback[] = [];

function createRequest(
  body: unknown,
  {
    token,
    headers,
  }: { token?: string | null; headers?: Record<string, string> } = {},
) {
  return apiV2App.request(
    apiV2Request("/feedbacks", { method: "POST", body, token, headers }),
  );
}

type ResponseBody = Record<string, unknown> & {
  code: string;
  errors: unknown[];
};

async function readBody(response: Response) {
  return (await response.json()) as ResponseBody;
}

const ALEX = { id: "member_2", name: "Alex Martin" };
const BUG = { id: "label_bug", name: "Bug" };
const COPY = { id: "label_copy", name: "Copy" };

/** The triage columns of a created row, as the read selects them. */
function storedTriage(data: Record<string, unknown>) {
  const labels = data.labels as { create: { labelId: string }[] } | undefined;
  return {
    assigneeId: data.assigneeId ?? null,
    assignee:
      data.assigneeId === ALEX.id
        ? { id: ALEX.id, user: { name: ALEX.name, email: "a@example.test" } }
        : null,
    priority: data.priority ?? null,
    dueDate: data.dueDate ?? null,
    labels: (labels?.create ?? []).map(({ labelId }) => ({
      labelId,
      label: [BUG, COPY].find((label) => label.id === labelId),
    })),
  };
}

const report = {
  reviewer: "reviewer_1",
  description: "The save button does nothing.",
  page_url: "https://client.test/settings",
};

beforeEach(() => {
  resetApiV2Doubles();
  stored = [];
  inngestSend.mockReset();
  inngestSend.mockResolvedValue({ ids: ["event_1"] });
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");

  seedReviewers([
    reviewerRow("reviewer_1"),
    reviewerRow("reviewer_elsewhere", { projectId: OTHER_PROJECT_ID }),
    reviewerRow("reviewer_inactive", { isActive: false }),
    reviewerRow("reviewer_video", { createdVia: "video" }),
    reviewerRow("reviewer_import", { createdVia: "import" }),
  ]);

  apiV2Prisma.feedback.create.mockImplementation(
    async ({ data }: { data: Record<string, unknown> }) => {
      const id = `feedback_${stored.length + 1}`;
      const row = {
        ...feedbackRow(id, {
          projectId: data.projectId as string,
          reviewerId: data.reviewerId as string,
          pageUrl: data.pageUrl as string,
          createdAt: "2026-12-16T10:00:00.000Z",
        }),
        status: data.status as string,
        origin: data.origin as string,
        description: data.description as string,
        selector: (data.selector as string | undefined) ?? null,
        metadata:
          (data.metadata as Record<string, unknown> | undefined) ?? null,
        activityEntries: data.activityEntries,
        ...storedTriage(data),
      };
      stored.push(row);
      return { id };
    },
  );
  apiV2Prisma.feedback.findFirst.mockImplementation(
    async ({ where }: { where: { id: string } }) => {
      const row = stored.find((feedback) => feedback.id === where.id);
      if (!row) return null;
      return {
        ...row,
        attachments: attachmentRows.filter(
          (attachment) => attachment.feedbackId === row.id,
        ),
      };
    },
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/v2/feedbacks", () => {
  it("creates the Feedback in the Reviewer's Project and answers 201 with its Location", async () => {
    const response = await createRequest({ ...report, selector: "#save" });

    expect(response.status).toBe(201);
    expect(response.headers.get("Location")).toBe(
      "/api/v2/feedbacks/feedback_1",
    );
    expect(await readBody(response)).toMatchObject({
      id: "feedback_1",
      status: "new",
      description: "The save button does nothing.",
      project: { id: PROJECT_ID },
      reviewer: { id: "reviewer_1" },
      page_url: "https://client.test/settings",
      selector: "#save",
    });
  });

  it("stores the origin api and a feedback.created entry whose Actor is the token", async () => {
    await createRequest(report);

    expect(stored[0]).toMatchObject({
      origin: "api",
      status: "new",
      activityEntries: {
        create: {
          type: "feedback.created",
          data: { origin: "api" },
          actorKind: "api",
          actorTokenId: API_TOKEN_ID,
        },
      },
    });
  });

  it("sends the creation event once, so Trackers and Notification channels act on it", async () => {
    await createRequest(report);

    expect(inngestSend).toHaveBeenCalledTimes(1);
    expect(inngestSend).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "feedback/created",
        data: { feedbackId: "feedback_1" },
      }),
    );
  });

  it("replays a repeated Idempotency-Key: nothing more is created and no event is sent", async () => {
    const headers = { "Idempotency-Key": "retry-1" };

    const first = await createRequest(report, { headers });
    const second = await createRequest(report, { headers });

    expect(second.status).toBe(201);
    expect(second.headers.get("Idempotent-Replayed")).toBe("true");
    expect(second.headers.get("Location")).toBe(first.headers.get("Location"));
    expect(stored).toHaveLength(1);
    expect(inngestSend).toHaveBeenCalledTimes(1);
  });

  it("answers 404 for a Reviewer outside the token's coverage, and writes nothing", async () => {
    seedApiToken(apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }));

    const response = await createRequest({
      ...report,
      reviewer: "reviewer_elsewhere",
    });

    expect(response.status).toBe(404);
    expect(stored).toEqual([]);
    expect(inngestSend).not.toHaveBeenCalled();
  });

  it.each([
    ["reviewer_inactive", "reviewer_inactive"],
    ["reviewer_video", "reviewer_not_allowed"],
    ["reviewer_import", "reviewer_not_allowed"],
  ])("refuses %s with %s on the field", async (reviewer, code) => {
    const response = await createRequest({ ...report, reviewer });

    expect(response.status).toBe(400);
    expect(await readBody(response)).toMatchObject({
      code: "validation_failed",
      errors: [expect.objectContaining({ pointer: "#/reviewer", code })],
    });
    expect(stored).toEqual([]);
    expect(inngestSend).not.toHaveBeenCalled();
  });

  it.each(["status", "created_at", "project"])(
    "refuses %s as an unknown field",
    async (field) => {
      const response = await createRequest({ ...report, [field]: "new" });

      expect(response.status).toBe(400);
      expect(stored).toEqual([]);
    },
  );

  it("refuses a blank description with no Attachment, on the field", async () => {
    const response = await createRequest({ ...report, description: "  " });

    expect(response.status).toBe(400);
    expect(await readBody(response)).toMatchObject({
      errors: [expect.objectContaining({ pointer: "#/description" })],
    });
  });

  it("refuses a creation past the Plan's Feedback ceiling with the figures, and writes nothing", async () => {
    apiV2Prisma.feedback.count.mockResolvedValue(FREE_PLAN_FEEDBACK_LIMIT);

    const response = await createRequest(report);

    expect(response.status).toBe(403);
    expect(await readBody(response)).toMatchObject({
      code: "plan_limit_reached",
      resource: "feedbacks",
      limit: FREE_PLAN_FEEDBACK_LIMIT,
      current: FREE_PLAN_FEEDBACK_LIMIT,
    });
    expect(stored).toEqual([]);
    expect(inngestSend).not.toHaveBeenCalled();
  });

  it("refuses a token holding only the legacy feedbacks:create", async () => {
    seedApiTokenScopes(["feedbacks:create"]);

    const response = await createRequest(report);

    expect(response.status).toBe(403);
    expect((await readBody(response)).code).toBe("insufficient_scope");
    expect(stored).toEqual([]);
  });

  describe("attachments", () => {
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

    it("attaches the files, and accepts an empty description beside them", async () => {
      uploaded("attachment_1");

      const response = await createRequest({
        ...report,
        description: "",
        attachments: ["attachment_1"],
      });

      expect(response.status).toBe(201);
      expect(await readBody(response)).toMatchObject({
        description: "",
        attachments: [
          expect.objectContaining({
            id: "attachment_1",
            feedback_id: "feedback_1",
          }),
        ],
      });
    });

    it("refuses an id uploaded by another caller on its pointer, and writes nothing", async () => {
      uploaded("attachment_1", { uploaderTokenId: "token_2" });

      const response = await createRequest({
        ...report,
        attachments: ["attachment_1"],
      });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        errors: [
          expect.objectContaining({
            pointer: "#/attachments/0",
            code: "attachment_not_found",
          }),
        ],
      });
      expect(stored).toEqual([]);
      expect(inngestSend).not.toHaveBeenCalled();
    });
  });

  describe("triage fields", () => {
    beforeEach(() => {
      // Alex is the Organization's one Member; Bug and Copy its Labels.
      apiV2Prisma.member.findMany.mockImplementation(
        async ({
          where,
        }: {
          where: { id: { in: string[] }; organizationId: string };
        }) =>
          where.organizationId === ORGANIZATION_ID &&
          where.id.in.includes(ALEX.id)
            ? [{ id: ALEX.id }]
            : [],
      );
      apiV2Prisma.label.findMany.mockImplementation(
        async ({
          where,
        }: {
          where: { id: { in: string[] }; organizationId: string };
        }) =>
          where.organizationId === ORGANIZATION_ID
            ? [BUG, COPY]
                .filter((label) => where.id.in.includes(label.id))
                .map(({ id }) => ({ id }))
            : [],
      );
    });

    it("creates the Feedback with its assignee, Labels, Priority and due date", async () => {
      const response = await createRequest({
        ...report,
        assignee: ALEX.id,
        labels: [COPY.id, BUG.id],
        priority: "urgent",
        due_date: "2026-12-11",
      });

      expect(response.status).toBe(201);
      const body = await readBody(response);
      expect(body).toMatchObject({
        assignee: ALEX.id,
        priority: "urgent",
        due_date: "2026-12-11",
      });
      expect([...(body.labels as string[])].sort()).toEqual([BUG.id, COPY.id]);
    });

    it("writes no Activity entry beside feedback.created", async () => {
      await createRequest({ ...report, priority: "low", labels: [BUG.id] });

      expect(stored[0]!.activityEntries).toMatchObject({
        create: { type: "feedback.created" },
      });
      expect(apiV2Prisma.activityEntry.create).not.toHaveBeenCalled();
    });

    it("accepts null for each field, as none", async () => {
      const response = await createRequest({
        ...report,
        assignee: null,
        priority: null,
        due_date: null,
        labels: [],
      });

      expect(response.status).toBe(201);
      expect(await readBody(response)).toMatchObject({
        assignee: null,
        labels: [],
        priority: null,
        due_date: null,
      });
    });

    it("refuses an assignee who is no Member with member_not_found, and writes and sends nothing", async () => {
      const response = await createRequest({
        ...report,
        assignee: "member_gone",
      });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        code: "validation_failed",
        errors: [
          expect.objectContaining({
            pointer: "#/assignee",
            code: "member_not_found",
          }),
        ],
      });
      expect(stored).toEqual([]);
      expect(inngestSend).not.toHaveBeenCalled();
    });

    it("refuses a Label of another Organization with label_not_found on its pointer", async () => {
      const response = await createRequest({
        ...report,
        labels: [BUG.id, "label_elsewhere"],
      });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        errors: [
          expect.objectContaining({
            pointer: "#/labels/1",
            code: "label_not_found",
          }),
        ],
      });
      expect(stored).toEqual([]);
      expect(inngestSend).not.toHaveBeenCalled();
    });

    it("refuses labels set to null on the field", async () => {
      const response = await createRequest({ ...report, labels: null });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        errors: [expect.objectContaining({ pointer: "#/labels" })],
      });
    });
  });
});
