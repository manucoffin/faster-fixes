import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Prisma,
  feedbackRow,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
} from "../../api-v2-test-doubles";
import { chargedKeys, connect, texts, toolNames } from "../mcp-test-client";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn(async () => "https://assets.example.test/signed"),
}));

// Tracker syncs, Notification channels and Webhook Deliveries fan out from
// the `feedback/status-changed` event.
const { inngestSend } = vi.hoisted(() => ({ inngestSend: vi.fn() }));
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

const FEEDBACK_ID = "11111111-1111-4111-8111-111111111111";
const LEGACY_SCOPES = [
  "feedbacks:read",
  "feedbacks:update_status",
  "feedbacks:create",
];

type Stored = ReturnType<typeof feedbackRow>;

/** The one Feedback the fake database holds; the guarded writes change it. */
let stored: Stored;

type Where = {
  id: string | { in: string[] };
  projectId?: { in: string[] };
  status?: { in: string[] };
};

/** Filtered the way Postgres would: id, covered Projects, guarded Status. */
function matchesStored(where: Where) {
  const ids = typeof where.id === "string" ? [where.id] : where.id.in;
  return (
    ids.includes(stored.id) &&
    (!where.projectId || where.projectId.in.includes(stored.projectId)) &&
    (!where.status || where.status.in.includes(stored.status))
  );
}

async function callTool(name: string, args: Record<string, unknown>) {
  const { client } = await connect();
  return client.callTool({
    name,
    arguments: { feedback_id: FEEDBACK_ID, ...args },
  });
}

beforeEach(() => {
  resetApiV2Doubles();
  vi.unstubAllEnvs();
  stored = feedbackRow(FEEDBACK_ID);

  apiV2Prisma.feedback.findFirst.mockImplementation(
    async ({ where }: { where: Where }) =>
      matchesStored(where) ? { ...stored } : null,
  );
  apiV2Prisma.feedback.findMany.mockImplementation(
    async ({ where }: { where: Where }) =>
      matchesStored(where) ? [{ id: stored.id, status: stored.status }] : [],
  );
  apiV2Prisma.feedback.updateManyAndReturn.mockImplementation(
    async ({ where, data }: { where: Where; data: { status: string } }) => {
      if (!matchesStored(where)) return [];
      stored = { ...stored, ...data };
      return [{ id: stored.id, reviewerId: stored.reviewerId }];
    },
  );
  apiV2Prisma.feedback.findUniqueOrThrow.mockImplementation(async () => ({
    id: stored.id,
    status: stored.status,
    updatedAt: stored.updatedAt,
  }));
  // Awaiting reply's own writes: "No reply needed" ends it.
  apiV2Prisma.feedback.updateMany.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: string; awaitingReplySince?: { not: null } };
      data: Partial<Stored>;
    }) => {
      if (where.id !== stored.id) return { count: 0 };
      if (where.awaitingReplySince && stored.awaitingReplySince === null) {
        return { count: 0 };
      }
      stored = { ...stored, ...data };
      return { count: 1 };
    },
  );
  inngestSend.mockResolvedValue(undefined);
});

describe("The Status tools a caller sees", () => {
  it("announces update_feedback with feedbacks:write, open world, and never update_feedback_status beside it", async () => {
    seedApiTokenScopes(["feedbacks:write", "feedbacks:update_status"]);
    const { client } = await connect();

    const { tools } = await client.listTools();
    const names = tools.map(({ name }) => name);

    expect(names).toContain("update_feedback");
    expect(names).not.toContain("update_feedback_status");
    expect(
      tools.find(({ name }) => name === "update_feedback")?.annotations,
    ).toMatchObject({ readOnlyHint: false, openWorldHint: true });
  });

  it("announces update_feedback_status, not update_feedback, to a token holding only feedbacks:update_status", async () => {
    seedApiTokenScopes(["feedbacks:update_status"]);
    const { client } = await connect();

    expect(await toolNames(client)).toEqual(["update_feedback_status"]);
  });

  it("shows a legacy token the five tool names of 0.x, and list_members, which feedbacks:read grants", async () => {
    seedApiTokenScopes(LEGACY_SCOPES);
    const { client } = await connect();

    expect((await toolNames(client)).sort()).toEqual([
      "create_feedbacks",
      "get_feedback",
      "list_feedbacks",
      "list_members",
      "list_videos",
      "update_feedback_status",
    ]);
  });

  it("announces neither to a token that may only read", async () => {
    seedApiTokenScopes(["feedbacks:read"]);
    const { client } = await connect();

    const names = await toolNames(client);

    expect(names).not.toContain("update_feedback");
    expect(names).not.toContain("update_feedback_status");
  });

  it("answers update_feedback_status as an unknown tool to a token that sees update_feedback", async () => {
    const { client } = await connect();

    await expect(
      client.callTool({
        name: "update_feedback_status",
        arguments: { feedback_id: FEEDBACK_ID, status: "resolved" },
      }),
    ).rejects.toThrow(/update_feedback_status not found/);
  });
});

describe("update_feedback", () => {
  it("sets the Status and answers id, status and awaiting_reply as JSON", async () => {
    const result = await callTool("update_feedback", { status: "resolved" });

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(texts(result)[0] ?? "")).toEqual({
      id: FEEDBACK_ID,
      status: "resolved",
      awaiting_reply: false,
    });
    expect(stored.status).toBe("resolved");
  });

  it("reads closed as archived and answers archived", async () => {
    const result = await callTool("update_feedback", { status: "closed" });

    expect(JSON.parse(texts(result)[0] ?? "")).toMatchObject({
      status: "archived",
    });
    expect(stored.status).toBe("archived");
  });

  it("attributes the change to the API token in the Activity, as REST does", async () => {
    apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "CI bot" });

    await callTool("update_feedback", { status: "in_progress" });

    expect(apiV2Prisma.activityEntry.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          feedbackId: FEEDBACK_ID,
          type: "feedback.status_changed",
          data: { previousStatus: "new", newStatus: "in_progress" },
          actorKind: "api",
          actorTokenId: API_TOKEN_ID,
          actorName: "CI bot",
        }),
      ],
    });
    expect(inngestSend).toHaveBeenCalledOnce();
  });

  it("ends Awaiting reply with awaiting_reply: false", async () => {
    stored = feedbackRow(FEEDBACK_ID, {
      awaitingReplySince: "2026-12-10T09:00:00.000Z",
    });

    const result = await callTool("update_feedback", { awaiting_reply: false });

    expect(JSON.parse(texts(result)[0] ?? "")).toEqual({
      id: FEEDBACK_ID,
      status: "new",
      awaiting_reply: false,
    });
    expect(stored.awaitingReplySince).toBeNull();
  });

  it("refuses awaiting_reply: true as a tool error on the field", async () => {
    const result = await callTool("update_feedback", { awaiting_reply: true });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toMatch(/Code: validation_failed/);
    expect(text).toMatch(/`awaiting_reply`: Only `false` is accepted/);
  });

  it("refuses notify without status as a tool error on the field", async () => {
    const result = await callTool("update_feedback", { notify: false });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toMatch(
      /`notify`: `notify` is accepted only together with `status`\./,
    );
  });

  it("answers a Feedback outside the coverage with not_found", async () => {
    seedApiToken(
      apiTokenRow(undefined, { chosenProjectIds: [OTHER_PROJECT_ID] }),
    );

    const result = await callTool("update_feedback", { status: "resolved" });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toMatch(/Code: not_found/);
    expect(stored.status).toBe("new");
    expect(stored.projectId).toBe(PROJECT_ID);
  });

  it("is charged as one write", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    const { client } = await connect();
    apiV2Prisma.$queryRaw.mockClear();

    await client.callTool({
      name: "update_feedback",
      arguments: { feedback_id: FEEDBACK_ID, status: "resolved" },
    });

    expect(chargedKeys()).toEqual([`v1:api:write:${ORGANIZATION_ID}`]);
  });
});

describe("update_feedback_status", () => {
  beforeEach(() => {
    seedApiTokenScopes(LEGACY_SCOPES);
  });

  it("sets the Status and answers the 0.x sentence", async () => {
    const result = await callTool("update_feedback_status", {
      status: "resolved",
    });

    expect(result.isError).toBeFalsy();
    expect(texts(result)).toEqual([
      `Feedback ${FEEDBACK_ID} status updated to "resolved".`,
    ]);
    expect(stored.status).toBe("resolved");
  });

  it("archives on closed and answers closed, as 0.x did", async () => {
    const result = await callTool("update_feedback_status", {
      status: "closed",
    });

    expect(texts(result)).toEqual([
      `Feedback ${FEEDBACK_ID} status updated to "closed".`,
    ]);
    expect(stored.status).toBe("archived");
  });

  it("takes only the 0.x arguments", async () => {
    const result = await callTool("update_feedback_status", {
      status: "resolved",
      awaiting_reply: false,
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toMatch(/`awaiting_reply`: /);
    expect(stored.status).toBe("new");
  });
});
