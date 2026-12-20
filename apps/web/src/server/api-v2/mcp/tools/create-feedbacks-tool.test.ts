import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";

import {
  apiTokenRow,
  apiV2Prisma,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
} from "../../api-v2-test-doubles";
import {
  chargedKeys,
  connect,
  MEMBER_USER_ID,
  memberCaller,
  texts,
  toolNames,
} from "../mcp-test-client";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn(async () => "https://assets.example.test/signed"),
}));

const { inngestSend } = vi.hoisted(() => ({ inngestSend: vi.fn() }));
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

const FREE_PLAN_FEEDBACK_LIMIT =
  PLAN_LIMITS[SubscriptionPlanName.Free].feedbacks;

const IMPORT_REVIEWER = {
  id: "reviewer_import",
  name: "Imported feedback",
  isActive: true,
};

type StoredFeedback = Record<string, unknown> & {
  id: string;
  projectId: string;
};

/** The Feedback the fake database holds, written by `create`. */
let stored: StoredFeedback[] = [];

function storedRow(id: string, data: Record<string, unknown>) {
  return {
    id,
    projectId: data.projectId as string,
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
    clickX: null,
    clickY: null,
    viewportWidth: null,
    viewportHeight: null,
    browserName: null,
    browserVersion: null,
    os: null,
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
    labels: [],
    transcript: null,
    createdAt: (data.createdAt as Date | undefined) ?? new Date(),
    updatedAt: new Date("2026-12-14T10:00:00.000Z"),
  };
}

function item(index: number) {
  return {
    description: `Imported ${index}`,
    page_url: `https://client.test/page-${index}`,
  };
}

async function callCreate(
  args: Record<string, unknown>,
  { defaultProject }: { defaultProject?: string } = {},
) {
  const { client } = await connect({ defaultProject });
  return client.callTool({ name: "create_feedbacks", arguments: args });
}

function jsonOf(result: Awaited<ReturnType<typeof callCreate>>) {
  return JSON.parse(texts(result)[0] ?? "") as Record<string, unknown>[];
}

beforeEach(() => {
  resetApiV2Doubles();
  stored = [];
  // Off the cloud every Organization has the unlimited self-hosted Plan.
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
      stored.filter(
        (row) =>
          where.id.in.includes(row.id) &&
          where.projectId.in.includes(row.projectId),
      ),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("create_feedbacks", () => {
  it("is announced with feedbacks:write or the legacy feedbacks:create only", async () => {
    for (const [scopes, announced] of [
      [["feedbacks:write"], true],
      [["feedbacks:create"], true],
      [["feedbacks:read", "feedbacks:update_status"], false],
    ] as const) {
      seedApiTokenScopes([...scopes]);
      const { client } = await connect();
      expect((await toolNames(client)).includes("create_feedbacks")).toBe(
        announced,
      );
    }
  });

  it("imports into the named Project and answers the created Feedback as JSON, in order", async () => {
    const result = await callCreate({
      project: PROJECT_ID,
      source: "bugherd",
      feedbacks: [{ ...item(1), selector: "#save" }, item(2)],
    });

    expect(result.isError).toBeFalsy();
    const created = jsonOf(result);
    expect(created).toHaveLength(2);
    expect(created[0]).toMatchObject({
      id: "feedback_1",
      status: "new",
      description: "Imported 1",
      page_url: "https://client.test/page-1",
      selector: "#save",
      project: { id: PROJECT_ID, name: "Marketing site" },
      metadata: { source: "bugherd" },
    });
    expect(created[1]).toMatchObject({ id: "feedback_2" });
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

    await callCreate({
      project: PROJECT_ID,
      reviewer_name: "Imported from BugHerd",
      feedbacks: [item(1)],
    });

    expect(apiV2Prisma.reviewer.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ name: "Imported from BugHerd" }),
      }),
    );
  });

  it("reads closed as archived and answers archived", async () => {
    const result = await callCreate({
      project: PROJECT_ID,
      feedbacks: [{ ...item(1), status: "closed" }],
    });

    expect(jsonOf(result)[0]).toMatchObject({ status: "archived" });
    expect(stored[0]?.status).toBe("archived");
  });

  it("fills project with the default Project, by its public ID", async () => {
    const result = await callCreate(
      { feedbacks: [item(1)] },
      { defaultProject: "proj_public_1" },
    );

    expect(result.isError).toBeFalsy();
    expect(stored[0]?.projectId).toBe(PROJECT_ID);
  });

  it("lets a named project win over the default", async () => {
    await callCreate(
      { project: OTHER_PROJECT_ID, feedbacks: [item(1)] },
      { defaultProject: PROJECT_ID },
    );

    expect(stored[0]?.projectId).toBe(OTHER_PROJECT_ID);
  });

  it("requires project when there is no default Project", async () => {
    const result = await callCreate({ feedbacks: [item(1)] });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toMatch(/Code: validation_failed/);
    expect(text).toMatch(/- `project`: Name the Project to import into/);
    expect(stored).toHaveLength(0);
  });

  it("reports a default Project the token does not reach", async () => {
    const result = await callCreate(
      { feedbacks: [item(1)] },
      { defaultProject: "proj_unknown" },
    );

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toMatch(/`\?project=proj_unknown`/);
    expect(stored).toHaveLength(0);
  });

  it("rejects the whole import when one item is faulty, and designates it", async () => {
    const result = await callCreate({
      project: PROJECT_ID,
      feedbacks: [item(1), { ...item(2), page_url: "not a url" }, item(3)],
    });

    expect(result.isError).toBe(true);
    const lines = (texts(result)[0] ?? "").split("\n");
    expect(lines).toContain("Code: validation_failed");
    expect(lines.slice(2)).toEqual([
      expect.stringMatching(/^- `feedbacks\.1\.page_url`: /),
    ]);
    expect(stored).toHaveLength(0);
  });

  it("refuses the 0.x item names and Attachments", async () => {
    const result = await callCreate({
      project: PROJECT_ID,
      feedbacks: [
        { ...item(1), comment: "v1 word", attachments: ["attachment_1"] },
      ],
    });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toMatch(/`feedbacks\.0\.comment`/);
    expect(text).toMatch(/`feedbacks\.0\.attachments`/);
  });

  describe("the triage fields of an item", () => {
    const ALEX = { id: "member_alex" };
    const BUG = { id: "label_bug" };

    beforeEach(() => {
      // Alex is the one Member, and Bug the one Label, of the Organization.
      apiV2Prisma.member.findMany.mockImplementation(
        async ({ where }: { where: { id: { in: string[] } } }) =>
          where.id.in.includes(ALEX.id) ? [ALEX] : [],
      );
      apiV2Prisma.label.findMany.mockImplementation(
        async ({ where }: { where: { id: { in: string[] } } }) =>
          where.id.in.includes(BUG.id) ? [BUG] : [],
      );
    });

    it("imports an item with its assignee, Labels, Priority and due date", async () => {
      const result = await callCreate({
        project: PROJECT_ID,
        feedbacks: [
          {
            ...item(1),
            assignee: ALEX.id,
            labels: [BUG.id],
            priority: "high",
            due_date: "2026-12-18",
          },
        ],
      });

      expect(result.isError).toBeFalsy();
      expect(apiV2Prisma.feedback.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            assigneeId: ALEX.id,
            priority: 3,
            dueDate: new Date("2026-12-18T00:00:00.000Z"),
            labels: { create: [{ labelId: BUG.id }] },
          }) as unknown,
        }),
      );
    });

    it("refuses an unknown Label on its item and place, with label_not_found, and imports nothing", async () => {
      const result = await callCreate({
        project: PROJECT_ID,
        feedbacks: [item(1), { ...item(2), labels: [BUG.id, "label_x"] }],
      });

      expect(result.isError).toBe(true);
      expect(texts(result)[0]).toMatch(
        /^- `feedbacks\.1\.labels\.1`: .*\(`label_not_found`\)$/m,
      );
      expect(stored).toHaveLength(0);
    });

    it("refuses an unknown Member on its item with member_not_found", async () => {
      const result = await callCreate({
        project: PROJECT_ID,
        feedbacks: [{ ...item(1), assignee: "member_x" }],
      });

      expect(result.isError).toBe(true);
      expect(texts(result)[0]).toMatch(
        /^- `feedbacks\.0\.assignee`: .*\(`member_not_found`\)$/m,
      );
      expect(stored).toHaveLength(0);
    });

    it("refuses a legacy token that sends one with insufficient_scope, and imports nothing", async () => {
      seedApiTokenScopes(["feedbacks:create"]);

      const result = await callCreate({
        project: PROJECT_ID,
        feedbacks: [{ ...item(1), priority: "urgent" }],
      });

      expect(result.isError).toBe(true);
      const [text] = texts(result);
      expect(text).toMatch(/Code: insufficient_scope/);
      expect(text).toMatch(/`priority`/);
      expect(stored).toHaveLength(0);
    });
  });

  it("refuses more than 100 items", async () => {
    const result = await callCreate({
      project: PROJECT_ID,
      feedbacks: Array.from({ length: 101 }, (_, index) => item(index)),
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toMatch(/`feedbacks`: /);
  });

  it("refuses an import past the Plan's Feedback ceiling with plan_limit_reached", async () => {
    apiV2Prisma.feedback.count.mockResolvedValue(FREE_PLAN_FEEDBACK_LIMIT - 1);

    const result = await callCreate({
      project: PROJECT_ID,
      feedbacks: [item(1), item(2)],
    });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toMatch(/Import 1 Feedback or fewer/);
    expect(text).toMatch(/Code: plan_limit_reached/);
    expect(stored).toHaveLength(0);
  });

  it("answers a Project outside the coverage with not_found", async () => {
    seedApiToken(apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }));

    const result = await callCreate({
      project: OTHER_PROJECT_ID,
      feedbacks: [item(1)],
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toMatch(/Code: not_found/);
    expect(stored).toHaveLength(0);
  });

  it("is charged as one write", async () => {
    const { client } = await connect();
    apiV2Prisma.$queryRaw.mockClear();

    await client.callTool({
      name: "create_feedbacks",
      arguments: { project: PROJECT_ID, feedbacks: [item(1)] },
    });

    expect(chargedKeys()).toEqual([`v1:api:write:${ORGANIZATION_ID}`]);
  });
});

describe("create_feedbacks with a Member as caller", () => {
  const SAM = { name: "Sam Lee", email: "sam@example.test" };

  async function importAsMember() {
    const { client } = await connect({
      caller: memberCaller({ scopes: ["feedbacks:write"] }),
    });
    return client.callTool({
      name: "create_feedbacks",
      arguments: { project: PROJECT_ID, feedbacks: [item(1)] },
    });
  }

  it("stays an import, its entry attributed to the Member and the client", async () => {
    apiV2Prisma.member.findFirst.mockImplementation(
      async ({
        where,
      }: {
        where: { userId: string; organizationId: string };
      }) =>
        where.userId === MEMBER_USER_ID &&
        where.organizationId === ORGANIZATION_ID
          ? { role: "member", user: SAM }
          : null,
    );

    const result = await importAsMember();

    expect(result.isError).toBeFalsy();
    expect(apiV2Prisma.feedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          origin: "import",
          activityEntries: {
            create: expect.objectContaining({
              type: "feedback.created",
              actorKind: "user",
              actorUserId: MEMBER_USER_ID,
              actorTokenId: null,
              actorName: SAM.name,
              actorClientName: "Claude Code",
            }) as unknown,
          },
        }) as unknown,
      }),
    );
  });

  it("refuses a User who is no longer a Member, and imports nothing", async () => {
    apiV2Prisma.member.findFirst.mockResolvedValue(null);

    const result = await importAsMember();

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toMatch(/Code: forbidden/);
    expect(stored).toHaveLength(0);
  });
});
