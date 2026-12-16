import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";

import {
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Prisma,
  attachmentRows,
  apiV2Request,
  LEGACY_API_TOKEN,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn(async () => "https://assets.example.test/signed"),
}));

// The storage double: a signed read names its key and its lifetime.
vi.mock("@/server/storage/objects", () => ({
  getStorageObjectUrl: ({ key }: { key: string }, expiresIn: number) =>
    Promise.resolve(`https://storage.test/${key}?expires=${expiresIn}`),
}));

// Webhook Deliveries and Tracker issues fan out from the Inngest events.
const inngestSend = vi.fn();
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

const { apiV2App } = await import("../app");

const FREE_PLAN_FEEDBACK_LIMIT =
  PLAN_LIMITS[SubscriptionPlanName.Free].feedbacks;

const IMPORT_REVIEWER = {
  id: "reviewer_import",
  name: "Imported feedback",
  isActive: true,
};

type StoredFeedback = Record<string, unknown> & { id: string };

/** The Feedback the fake database holds, written by `create`. */
let stored: StoredFeedback[] = [];

function storedRow(id: string, data: Record<string, unknown>) {
  return {
    id,
    projectId: data.projectId,
    project: { id: data.projectId, name: "Marketing site" },
    status: data.status,
    description: data.description,
    videoId: null,
    pageUrl: data.pageUrl,
    startMs: null,
    endMs: null,
    frameX: null,
    frameY: null,
    frameWidth: null,
    frameHeight: null,
    selector: data.selector ?? null,
    clickX: data.clickX ?? null,
    clickY: data.clickY ?? null,
    viewportWidth: data.viewportWidth ?? null,
    viewportHeight: data.viewportHeight ?? null,
    browserName: data.browserName ?? null,
    browserVersion: data.browserVersion ?? null,
    os: data.os ?? null,
    screenshot: null,
    metadata: data.metadata ?? null,
    diagnosticTrail: null,
    customMetadata: null,
    reviewer: { id: IMPORT_REVIEWER.id, name: IMPORT_REVIEWER.name },
    video: null,
    recording: null,
    recordingId: null,
    recordingDurationMs: null,
    recordingFormatVersion: null,
    recordingForm: null,
    recordingSteps: null,
    recordingStepsVersion: null,
    attachments: [],
    ...storedTriage(data),
    transcript: null,
    createdAt: (data.createdAt as Date | undefined) ?? new Date(),
    updatedAt: new Date("2026-12-14T10:00:00.000Z"),
  };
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

function importRequest(body: unknown, token?: string | null) {
  return apiV2App.request(
    apiV2Request("/feedbacks/batch", { method: "POST", body, token }),
  );
}

/** The fields of a `201` or a problem body the tests read. */
type ResponseBody = {
  data: Array<Record<string, unknown>>;
  code: string;
  detail: string;
  errors: unknown[];
};

async function readBody(response: Response) {
  return (await response.json()) as ResponseBody;
}

function item(index: number) {
  return {
    description: `Imported ${index}`,
    page_url: `https://client.test/page-${index}`,
  };
}

beforeEach(() => {
  resetApiV2Doubles();
  stored = [];
  // The Plan resolver reads the cloud flag: off the cloud every Organization
  // has the unlimited self-hosted Plan.
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");

  apiV2Prisma.reviewer.findFirst.mockResolvedValue(IMPORT_REVIEWER);
  apiV2Prisma.feedback.create.mockImplementation(
    async ({ data }: { data: Record<string, unknown> }) => {
      const row = storedRow(`feedback_${stored.length + 1}`, data);
      stored.push(row);
      return {
        id: row.id,
        status: row.status,
        description: row.description,
        pageUrl: row.pageUrl,
        createdAt: row.createdAt,
      };
    },
  );
  apiV2Prisma.feedback.findMany.mockImplementation(
    async ({
      where,
    }: {
      where: { id: { in: string[] }; projectId: { in: string[] } };
    }) =>
      // Reversed, so the answer's order is the route's doing.
      stored
        .filter(
          (row) =>
            where.id.in.includes(row.id) &&
            where.projectId.in.includes(row.projectId as string),
        )
        .map((row) => ({
          ...row,
          // What the import attached to it.
          attachments: attachmentRows.filter(
            (attachment) => attachment.feedbackId === row.id,
          ),
        }))
        .reverse(),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/v2/feedbacks/batch", () => {
  it("imports the batch and answers 201 with the created Feedback in the order sent", async () => {
    const response = await importRequest({
      project: PROJECT_ID,
      source: "bugherd",
      items: [
        {
          ...item(1),
          status: "archived",
          selector: "#save",
          click_x: 12,
          click_y: 34,
          viewport_width: 1280,
          viewport_height: 800,
          browser_name: "Firefox",
          browser_version: "133",
          os: "macOS",
          created_at: "2026-10-02T08:15:00.000Z",
        },
        item(2),
      ],
    });

    expect(response.status).toBe(201);
    const body = await readBody(response);
    expect(body.data).toHaveLength(2);
    expect(body.data[0]).toMatchObject({
      id: "feedback_1",
      status: "archived",
      description: "Imported 1",
      project: { id: PROJECT_ID, name: "Marketing site" },
      reviewer: { id: IMPORT_REVIEWER.id, name: "Imported feedback" },
      page_url: "https://client.test/page-1",
      selector: "#save",
      click_x: 12,
      click_y: 34,
      viewport_width: 1280,
      viewport_height: 800,
      browser_name: "Firefox",
      browser_version: "133",
      os: "macOS",
      metadata: { source: "bugherd" },
      created_at: "2026-10-02T08:15:00.000Z",
    });
    expect(body.data[1]).toMatchObject({
      id: "feedback_2",
      status: "new",
      description: "Imported 2",
    });
  });

  it("publishes no event, so no Webhook or Tracker issue follows an import", async () => {
    const response = await importRequest({
      project: PROJECT_ID,
      items: [item(1)],
    });

    expect(response.status).toBe(201);
    expect(inngestSend).not.toHaveBeenCalled();
  });

  it("attributes the batch to the Reviewer named by reviewer_name", async () => {
    apiV2Prisma.reviewer.findFirst.mockResolvedValue(null);
    apiV2Prisma.reviewer.create.mockImplementation(
      async ({ data }: { data: { name: string } }) => ({
        id: "reviewer_new",
        name: data.name,
        isActive: true,
      }),
    );

    const response = await importRequest({
      project: PROJECT_ID,
      reviewer_name: "Imported from BugHerd",
      items: [item(1)],
    });

    expect(response.status).toBe(201);
    expect(apiV2Prisma.reviewer.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ name: "Imported from BugHerd" }),
      }),
    );
  });

  it("rejects the whole batch when one item is invalid, pointing at it", async () => {
    const response = await importRequest({
      project: PROJECT_ID,
      items: [item(1), { ...item(2), page_url: "not a url" }, item(3)],
    });

    expect(response.status).toBe(400);
    const body = await readBody(response);
    expect(body.code).toBe("validation_failed");
    expect(body.errors).toEqual([
      expect.objectContaining({ pointer: "#/items/1/page_url" }),
    ]);
    expect(stored).toHaveLength(0);
  });

  it("refuses an unknown field in an item", async () => {
    const response = await importRequest({
      project: PROJECT_ID,
      items: [{ ...item(1), comment: "v1 word" }],
    });

    expect(response.status).toBe(400);
    expect((await readBody(response)).errors).toEqual([
      expect.objectContaining({
        pointer: "#/items/0/comment",
        code: "unknown_field",
      }),
    ]);
  });

  it("refuses `closed`, a Status v2 does not know", async () => {
    const response = await importRequest({
      project: PROJECT_ID,
      items: [{ ...item(1), status: "closed" }],
    });

    expect(response.status).toBe(400);
    expect((await readBody(response)).errors).toEqual([
      expect.objectContaining({ pointer: "#/items/0/status" }),
    ]);
  });

  it("refuses a batch with no item", async () => {
    const response = await importRequest({ project: PROJECT_ID, items: [] });

    expect(response.status).toBe(400);
    expect((await readBody(response)).errors).toEqual([
      expect.objectContaining({ pointer: "#/items" }),
    ]);
    expect(stored).toHaveLength(0);
  });

  it("refuses a batch of more than 100 items", async () => {
    const items = Array.from({ length: 101 }, (_, index) => item(index));

    const response = await importRequest({ project: PROJECT_ID, items });

    expect(response.status).toBe(400);
    expect((await readBody(response)).errors).toEqual([
      expect.objectContaining({ pointer: "#/items" }),
    ]);
    expect(stored).toHaveLength(0);
  });

  it("imports exactly 100 items", async () => {
    // Self-hosted: no Plan ceiling stands below the batch ceiling.
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const items = Array.from({ length: 100 }, (_, index) => item(index));

    const response = await importRequest({ project: PROJECT_ID, items });

    expect(response.status).toBe(201);
    expect((await readBody(response)).data).toHaveLength(100);
  });

  it("refuses a batch beyond the Plan's Feedback ceiling with the figures", async () => {
    apiV2Prisma.feedback.count.mockResolvedValue(FREE_PLAN_FEEDBACK_LIMIT - 1);

    const response = await importRequest({
      project: PROJECT_ID,
      items: [item(1), item(2)],
    });

    expect(response.status).toBe(403);
    expect(response.headers.get("Content-Type")).toBe(
      "application/problem+json",
    );
    const body = await readBody(response);
    expect(body).toMatchObject({
      status: 403,
      code: "plan_limit_reached",
      resource: "feedbacks",
      limit: FREE_PLAN_FEEDBACK_LIMIT,
      current: FREE_PLAN_FEEDBACK_LIMIT - 1,
    });
    expect(body.detail).toMatch(/Import 1 Feedback or fewer/);
    expect(stored).toHaveLength(0);
  });

  it("answers 404 for a Project outside the token's coverage", async () => {
    seedApiToken(apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }));

    const response = await importRequest({
      project: OTHER_PROJECT_ID,
      items: [item(1)],
    });

    expect(response.status).toBe(404);
    expect((await readBody(response)).code).toBe("not_found");
    expect(stored).toHaveLength(0);
  });

  it("answers 404 for a Project's public id, accepted nowhere on v2", async () => {
    const response = await importRequest({
      project: "proj_public_1",
      items: [item(1)],
    });

    expect(response.status).toBe(404);
    expect(stored).toHaveLength(0);
  });

  it("lets a token holding only the legacy feedbacks:create import", async () => {
    seedApiTokenScopes(["feedbacks:create"]);

    const response = await importRequest({
      project: PROJECT_ID,
      items: [item(1)],
    });

    expect(response.status).toBe(201);
  });

  it("lets a legacy ff_agent_ token import", async () => {
    const response = await importRequest(
      { project: PROJECT_ID, items: [item(1)] },
      LEGACY_API_TOKEN,
    );

    expect(response.status).toBe(201);
  });

  it("refuses a token holding neither write scope with 403 insufficient_scope", async () => {
    seedApiTokenScopes(["feedbacks:read", "feedbacks:update_status"]);

    const response = await importRequest({
      project: PROJECT_ID,
      items: [item(1)],
    });

    expect(response.status).toBe(403);
    expect((await readBody(response)).code).toBe("insufficient_scope");
    expect(stored).toHaveLength(0);
  });

  it("answers 401 without a token", async () => {
    const response = await importRequest(
      { project: PROJECT_ID, items: [item(1)] },
      null,
    );

    expect(response.status).toBe(401);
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

    it("imports items with and without Attachments, one of files alone, each answered with its Attachments", async () => {
      uploaded("attachment_1");
      uploaded("attachment_2");
      uploaded("attachment_3");

      const response = await importRequest({
        project: PROJECT_ID,
        items: [
          { ...item(1), attachments: ["attachment_1", "attachment_2"] },
          item(2),
          { ...item(3), description: "", attachments: ["attachment_3"] },
        ],
      });

      expect(response.status).toBe(201);
      const { data } = await readBody(response);
      expect(data.map((feedback) => feedback.attachments)).toEqual([
        [
          expect.objectContaining({
            id: "attachment_1",
            feedback_id: "feedback_1",
            comment_id: null,
            url: "https://storage.test/attachments/organization_1/attachment_1/file?expires=300",
            url_expires_at: expect.any(String),
          }),
          expect.objectContaining({ id: "attachment_2" }),
        ],
        [],
        [expect.objectContaining({ id: "attachment_3" })],
      ]);
      expect(data[2]).toMatchObject({ description: "" });
    });

    it("rejects the whole batch for an id that cannot be attached, pointed at within its item", async () => {
      uploaded("attachment_1");
      uploaded("attachment_2", { uploaderTokenId: "token_2" });

      const response = await importRequest({
        project: PROJECT_ID,
        items: [
          { ...item(1), attachments: ["attachment_1"] },
          { ...item(2), attachments: ["attachment_2"] },
        ],
      });

      expect(response.status).toBe(400);
      const body = await readBody(response);
      expect(body.code).toBe("validation_failed");
      expect(body.errors).toEqual([
        expect.objectContaining({
          pointer: "#/items/1/attachments/0",
          code: "attachment_not_found",
        }),
      ]);
      expect(stored).toHaveLength(0);
      expect(attachmentRows.every((row) => row.feedbackId === null)).toBe(true);
    });

    it("refuses an id still uploading as attachment_not_ready", async () => {
      uploaded("attachment_1", { state: "uploading" });

      const response = await importRequest({
        project: PROJECT_ID,
        items: [{ ...item(1), attachments: ["attachment_1"] }],
      });

      expect(response.status).toBe(400);
      expect((await readBody(response)).errors).toEqual([
        expect.objectContaining({
          pointer: "#/items/0/attachments/0",
          code: "attachment_not_ready",
        }),
      ]);
    });

    it("refuses the same id on two items of one batch", async () => {
      uploaded("attachment_1");

      const response = await importRequest({
        project: PROJECT_ID,
        items: [
          { ...item(1), attachments: ["attachment_1"] },
          { ...item(2), attachments: ["attachment_1"] },
        ],
      });

      expect(response.status).toBe(400);
      expect((await readBody(response)).errors).toEqual([
        expect.objectContaining({
          pointer: "#/items/1/attachments/0",
          code: "attachment_already_attached",
        }),
      ]);
      expect(stored).toHaveLength(0);
    });

    it("refuses an item with a blank description and no Attachment", async () => {
      const response = await importRequest({
        project: PROJECT_ID,
        items: [item(1), { ...item(2), description: "  " }],
      });

      expect(response.status).toBe(400);
      expect((await readBody(response)).errors).toEqual([
        expect.objectContaining({ pointer: "#/items/1/description" }),
      ]);
      expect(stored).toHaveLength(0);
    });

    it("refuses more than 5 Attachments on one item", async () => {
      const response = await importRequest({
        project: PROJECT_ID,
        items: [
          {
            ...item(1),
            attachments: ["a", "b", "c", "d", "e", "f"],
          },
        ],
      });

      expect(response.status).toBe(400);
      expect((await readBody(response)).errors).toEqual([
        expect.objectContaining({ pointer: "#/items/0/attachments" }),
      ]);
    });

    it("refuses a token holding only the legacy feedbacks:create that sends the field", async () => {
      seedApiTokenScopes(["feedbacks:create"]);
      uploaded("attachment_1");

      const response = await importRequest({
        project: PROJECT_ID,
        items: [item(1), { ...item(2), attachments: [] }],
      });

      expect(response.status).toBe(403);
      expect((await readBody(response)).code).toBe("insufficient_scope");
      expect(stored).toHaveLength(0);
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

    const triaged = {
      ...item(1),
      assignee: ALEX.id,
      labels: [BUG.id, COPY.id, BUG.id],
      priority: "high",
      due_date: "2026-12-18",
    };

    it("imports items with their assignee, Labels, Priority and due date, and answers them", async () => {
      const response = await importRequest({
        project: PROJECT_ID,
        items: [triaged, item(2)],
      });

      expect(response.status).toBe(201);
      const { data } = await readBody(response);
      expect(data[0]).toMatchObject({
        assignee: ALEX.id,
        priority: "high",
        due_date: "2026-12-18",
      });
      expect([...(data[0]!.labels as string[])].sort()).toEqual([
        BUG.id,
        COPY.id,
      ]);
      expect(data[1]).toMatchObject({
        assignee: null,
        labels: [],
        priority: null,
        due_date: null,
      });
    });

    it("writes no Activity entry beside feedback.created and creates no Label", async () => {
      await importRequest({ project: PROJECT_ID, items: [triaged] });

      const [{ data }] = apiV2Prisma.feedback.create.mock.calls[0] as [
        { data: { activityEntries: { create: { type: string } } } },
      ];
      expect(data.activityEntries.create.type).toBe("feedback.created");
      expect(apiV2Prisma.activityEntry.create).not.toHaveBeenCalled();
      expect(apiV2Prisma.label.create).not.toHaveBeenCalled();
      expect(inngestSend).not.toHaveBeenCalled();
    });

    it("rejects the whole batch for a Label of no item's Organization, on its pointer", async () => {
      const response = await importRequest({
        project: PROJECT_ID,
        items: [triaged, { ...item(2), labels: [BUG.id, "label_elsewhere"] }],
      });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        code: "validation_failed",
        errors: [
          expect.objectContaining({
            pointer: "#/items/1/labels/1",
            code: "label_not_found",
          }),
        ],
      });
      expect(stored).toHaveLength(0);
    });

    it("rejects the whole batch for an assignee who is no Member, on its pointer", async () => {
      const response = await importRequest({
        project: PROJECT_ID,
        items: [item(1), item(2), { ...item(3), assignee: "member_gone" }],
      });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        errors: [
          expect.objectContaining({
            pointer: "#/items/2/assignee",
            code: "member_not_found",
          }),
        ],
      });
      expect(stored).toHaveLength(0);
    });

    it.each([
      ["priority", "critical", "#/items/0/priority"],
      ["due_date", "2026-02-30", "#/items/0/due_date"],
    ])("refuses an invalid %s on the field", async (field, value, pointer) => {
      const response = await importRequest({
        project: PROJECT_ID,
        items: [{ ...item(1), [field]: value }],
      });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        errors: [expect.objectContaining({ pointer })],
      });
      expect(stored).toHaveLength(0);
    });

    it("refuses more than 10 distinct Labels on one item", async () => {
      const response = await importRequest({
        project: PROJECT_ID,
        items: [
          {
            ...item(1),
            labels: Array.from({ length: 11 }, (_, index) => `l_${index}`),
          },
        ],
      });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        errors: [expect.objectContaining({ pointer: "#/items/0/labels" })],
      });
    });

    it.each(["assignee", "labels", "priority", "due_date"] as const)(
      "refuses a token holding only the legacy feedbacks:create that sends %s, and imports nothing",
      async (field) => {
        seedApiTokenScopes(["feedbacks:create"]);

        const response = await importRequest({
          project: PROJECT_ID,
          items: [item(1), { ...item(2), [field]: triaged[field] }],
        });

        expect(response.status).toBe(403);
        const body = await readBody(response);
        expect(body.code).toBe("insufficient_scope");
        expect(body.detail).toContain(`\`${field}\``);
        expect(stored).toHaveLength(0);
      },
    );
  });
});
