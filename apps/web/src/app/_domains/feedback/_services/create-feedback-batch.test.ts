import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";
import { BadRequestError, NotFoundError } from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BatchItemAttachmentError } from "../_helpers/attachment-refusal";
import { createFeedbackBatch } from "./create-feedback-batch";

type FakeDb = NonNullable<Parameters<typeof createFeedbackBatch>[1]>;

const ORGANIZATION_ID = "organization_1";
const COVERED_PROJECT_IDS = ["project_1"];
const REVIEWER_ID = "reviewer_1";

/** The Free plan's feedback ceiling, which the fake subscription row resolves to. */
const FREE_PLAN_FEEDBACK_LIMIT =
  PLAN_LIMITS[SubscriptionPlanName.Free].feedbacks;

const createdRow = {
  id: "feedback_2",
  status: "new",
  description: "Typo in the footer",
  pageUrl: "https://client.test/",
  createdAt: new Date("2026-01-02T03:04:05.000Z"),
};

const feedbackItem = {
  description: "Typo in the footer",
  pageUrl: "https://client.test/",
};

type AttachmentRow = {
  id: string;
  organizationId: string;
  state: string;
  feedbackId: string | null;
  commentId: string | null;
  uploaderKind: string;
  uploaderTokenId: string | null;
};

/** A ready, unattached Attachment the calling token uploaded. */
function uploaded(id: string): AttachmentRow {
  return {
    id,
    organizationId: ORGANIZATION_ID,
    state: "ready",
    feedbackId: null,
    commentId: null,
    uploaderKind: "api",
    uploaderTokenId: "token_1",
  };
}

/**
 * A database with room left under the plan: no subscription row (Free plan),
 * an existing import reviewer, the given Attachments, and a transaction that
 * runs its callback on the same client.
 */
function fakeDb(
  overrides: { feedbackCount?: number[]; attachments?: AttachmentRow[] } = {},
) {
  const attachments = overrides.attachments ?? [];
  const matches = (row: AttachmentRow, where: Record<string, unknown>) =>
    Object.entries(where).every(([field, value]) =>
      value !== null && typeof value === "object" && "in" in value
        ? (value.in as unknown[]).includes(row[field as keyof AttachmentRow])
        : row[field as keyof AttachmentRow] === value,
    );
  const counts = overrides.feedbackCount ?? [0, 0];
  const count = vi.fn();
  counts.forEach((value) => count.mockResolvedValueOnce(value));
  count.mockResolvedValue(counts[counts.length - 1] ?? 0);

  const db = {
    subscription: { findFirst: vi.fn().mockResolvedValue(null) },
    feedback: {
      count,
      create: vi.fn().mockResolvedValue(createdRow),
    },
    attachment: {
      findMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
        attachments.filter((row) => matches(row, where)),
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: Record<string, unknown>;
          data: Partial<AttachmentRow>;
        }) => {
          const rows = attachments.filter((row) => matches(row, where));
          rows.forEach((row) => Object.assign(row, data));
          return { count: rows.length };
        },
      ),
    },
    reviewer: {
      findFirst: vi.fn().mockResolvedValue({
        id: REVIEWER_ID,
        name: "Imported feedback",
        isActive: true,
      }),
      create: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation(
    async (run: (tx: typeof db) => Promise<unknown>) => run(db),
  );
  return { db: db as unknown as FakeDb, attachments };
}

beforeEach(() => {
  // The plan resolver reads the cloud flag: without it every organization gets
  // the unlimited self-hosted plan and the limit branch is unreachable.
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const API_TOKEN = { id: "token_1", name: "Migration script" };

describe("createFeedbackBatch", () => {
  it("reports a Project outside the token's coverage as not found", async () => {
    const { db } = fakeDb();

    await expect(
      createFeedbackBatch(
        {
          projectId: "someone-elses",
          organizationId: ORGANIZATION_ID,
          apiToken: API_TOKEN,
          projectIds: COVERED_PROJECT_IDS,
          items: [feedbackItem],
        },
        db,
      ),
    ).rejects.toThrow(new NotFoundError("Project not found"));
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("returns the plan limit counters instead of importing a batch that would cross it", async () => {
    const { db } = fakeDb({ feedbackCount: [FREE_PLAN_FEEDBACK_LIMIT] });

    const result = await createFeedbackBatch(
      {
        projectId: "project_1",
        organizationId: ORGANIZATION_ID,
        apiToken: API_TOKEN,
        projectIds: COVERED_PROJECT_IDS,
        items: [feedbackItem],
      },
      db,
    );

    expect(result).toEqual({
      limitExceeded: true,
      current: FREE_PLAN_FEEDBACK_LIMIT,
      limit: FREE_PLAN_FEEDBACK_LIMIT,
      requested: 1,
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a whole batch that would cross the plan limit even with room for part of it", async () => {
    const { db } = fakeDb({ feedbackCount: [FREE_PLAN_FEEDBACK_LIMIT - 1] });

    const result = await createFeedbackBatch(
      {
        projectId: "project_1",
        organizationId: ORGANIZATION_ID,
        apiToken: API_TOKEN,
        projectIds: COVERED_PROJECT_IDS,
        items: [feedbackItem, feedbackItem],
      },
      db,
    );

    expect(result).toEqual({
      limitExceeded: true,
      current: FREE_PLAN_FEEDBACK_LIMIT - 1,
      limit: FREE_PLAN_FEEDBACK_LIMIT,
      requested: 2,
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("creates the batch and returns the resolved project and reviewer", async () => {
    const { db } = fakeDb();

    const result = await createFeedbackBatch(
      {
        projectId: "project_1",
        organizationId: ORGANIZATION_ID,
        apiToken: API_TOKEN,
        projectIds: COVERED_PROJECT_IDS,
        source: "bugherd",
        items: [feedbackItem],
      },
      db,
    );

    expect(result).toEqual({
      limitExceeded: false,
      projectId: "project_1",
      feedbacks: [createdRow],
      reviewer: { id: REVIEWER_ID, name: "Imported feedback" },
      atLimit: false,
    });
    expect(db.feedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          projectId: "project_1",
          reviewerId: REVIEWER_ID,
          origin: "import",
          status: "new",
          metadata: { source: "bugherd" },
          activityEntries: {
            create: {
              type: "feedback.created",
              data: { origin: "import" },
              actorKind: "api",
              actorUserId: null,
              actorReviewerId: null,
              actorTokenId: "token_1",
              actorTracker: null,
              actorName: "Migration script",
              actorClientName: null,
              createdAt: undefined,
            },
          },
        }),
      }),
    );
  });

  it("dates the creation entry of a migrated Feedback like the Feedback", async () => {
    const { db } = fakeDb();

    await createFeedbackBatch(
      {
        projectId: "project_1",
        organizationId: ORGANIZATION_ID,
        apiToken: API_TOKEN,
        projectIds: COVERED_PROJECT_IDS,
        items: [{ ...feedbackItem, createdAt: "2025-03-04T05:06:07.000Z" }],
      },
      db,
    );

    const createdAt = new Date("2025-03-04T05:06:07.000Z");
    expect(db.feedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          createdAt,
          activityEntries: {
            create: expect.objectContaining({
              type: "feedback.created",
              createdAt,
            }),
          },
        }),
      }),
    );
  });

  it("drops an area geometry so an agent only creates an element Selection", async () => {
    const { db } = fakeDb();
    const elementSelection = {
      viewport: { width: 1280, height: 720 },
      element: { left: 10, top: 20, width: 80, height: 32 },
      click: { x: 12, y: 24 },
    };

    await createFeedbackBatch(
      {
        projectId: "project_1",
        organizationId: ORGANIZATION_ID,
        apiToken: API_TOKEN,
        projectIds: COVERED_PROJECT_IDS,
        items: [
          {
            ...feedbackItem,
            selector: "main",
            metadata: {
              elementDescription: "main",
              selection: {
                viewport: { width: 1280, height: 720 },
                area: { left: 40, top: 120, width: 320, height: 180 },
              },
            },
          },
          { ...feedbackItem, metadata: { selection: elementSelection } },
        ],
      },
      db,
    );

    expect(db.feedback.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({
          metadata: { elementDescription: "main" },
        }),
      }),
    );
    expect(db.feedback.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          metadata: { selection: elementSelection },
        }),
      }),
    );
  });

  it("reports the caller as at the cap once the batch fills the plan", async () => {
    const { db } = fakeDb({
      feedbackCount: [FREE_PLAN_FEEDBACK_LIMIT - 1, FREE_PLAN_FEEDBACK_LIMIT],
    });

    const result = await createFeedbackBatch(
      {
        projectId: "project_1",
        organizationId: ORGANIZATION_ID,
        apiToken: API_TOKEN,
        projectIds: COVERED_PROJECT_IDS,
        items: [feedbackItem],
      },
      db,
    );

    expect(result).toMatchObject({ limitExceeded: false, atLimit: true });
  });

  describe("attachments", () => {
    it("attaches each item's Attachments to the Feedback it creates", async () => {
      const { db, attachments } = fakeDb({
        attachments: [uploaded("attachment_1"), uploaded("attachment_2")],
      });

      await createFeedbackBatch(
        {
          projectId: "project_1",
          organizationId: ORGANIZATION_ID,
          apiToken: API_TOKEN,
          projectIds: COVERED_PROJECT_IDS,
          items: [
            {
              ...feedbackItem,
              description: "",
              attachmentIds: ["attachment_1", "attachment_2"],
            },
          ],
        },
        db,
      );

      expect(attachments.map((row) => row.feedbackId)).toEqual([
        createdRow.id,
        createdRow.id,
      ]);
    });

    it("refuses an id a second item of the batch names, pointing at that item", async () => {
      const { db } = fakeDb({ attachments: [uploaded("attachment_1")] });

      const result = createFeedbackBatch(
        {
          projectId: "project_1",
          organizationId: ORGANIZATION_ID,
          apiToken: API_TOKEN,
          projectIds: COVERED_PROJECT_IDS,
          items: [
            { ...feedbackItem, attachmentIds: ["attachment_1"] },
            feedbackItem,
            { ...feedbackItem, attachmentIds: ["attachment_1"] },
          ],
        },
        db,
      );

      await expect(result).rejects.toBeInstanceOf(BatchItemAttachmentError);
      await expect(result).rejects.toMatchObject({
        reason: "attachment_already_attached",
        itemIndex: 2,
        index: 0,
      });
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it("refuses an id another token uploaded, pointing at its item", async () => {
      const { db } = fakeDb({
        attachments: [
          { ...uploaded("attachment_1"), uploaderTokenId: "token_2" },
        ],
      });

      await expect(
        createFeedbackBatch(
          {
            projectId: "project_1",
            organizationId: ORGANIZATION_ID,
            apiToken: API_TOKEN,
            projectIds: COVERED_PROJECT_IDS,
            items: [
              feedbackItem,
              { ...feedbackItem, attachmentIds: ["attachment_1"] },
            ],
          },
          db,
        ),
      ).rejects.toMatchObject({
        reason: "attachment_not_found",
        itemIndex: 1,
        index: 0,
      });
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it("refuses an item with neither a description nor an Attachment", async () => {
      const { db } = fakeDb();

      await expect(
        createFeedbackBatch(
          {
            projectId: "project_1",
            organizationId: ORGANIZATION_ID,
            apiToken: API_TOKEN,
            projectIds: COVERED_PROJECT_IDS,
            items: [{ ...feedbackItem, description: " " }],
          },
          db,
        ),
      ).rejects.toBeInstanceOf(BadRequestError);
      expect(db.$transaction).not.toHaveBeenCalled();
    });
  });
});
