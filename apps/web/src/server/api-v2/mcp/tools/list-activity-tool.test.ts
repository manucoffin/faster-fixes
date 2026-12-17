import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  activityEntryRow,
  apiV2Prisma,
  fakeActivityTable,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiTokenScopes,
} from "../../api-v2-test-doubles";
import {
  chargedKeys,
  connect,
  jsonIdsOf,
  responses,
  texts,
} from "../mcp-test-client";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

beforeEach(() => {
  resetApiV2Doubles();
  responses.length = 0;
});

/** Newest first: e4 .. e1, across both covered Projects. */
function seedActivity() {
  fakeActivityTable({
    entries: [
      activityEntryRow("e4", {
        feedbackId: "feedback_2",
        projectId: OTHER_PROJECT_ID,
        type: "feedback.status_changed",
        data: { previousStatus: "new", newStatus: "resolved" },
        createdAt: "2026-11-05T10:00:00.000Z",
        actor: { kind: "tracker", tracker: "jira", name: "Jira" },
      }),
      activityEntryRow("e3", {
        feedbackId: "feedback_1",
        type: "feedback.priority_changed",
        data: { previousPriority: null, newPriority: "urgent" },
        createdAt: "2026-11-04T12:00:00.000Z",
        actor: { kind: "api", tokenId: "token_9", name: "Deploy bot" },
      }),
      activityEntryRow("e2", {
        feedbackId: "feedback_1",
        type: "feedback.status_changed",
        data: { previousStatus: "new", newStatus: "in_progress" },
        createdAt: "2026-11-04T10:00:00.000Z",
      }),
      activityEntryRow("e1", {
        feedbackId: "feedback_1",
        createdAt: "2026-11-03T10:00:00.000Z",
      }),
    ],
  });
}

async function callListActivity(
  args: Record<string, unknown> = {},
  defaultProject?: string,
) {
  const { client } = await connect({ defaultProject });
  return client.callTool({ name: "list_activity", arguments: args });
}

describe("list_activity", () => {
  beforeEach(() => {
    seedApiTokenScopes(["feedbacks:read"]);
    seedActivity();
  });

  it("is announced with feedbacks:read, read-only, and says names are data", async () => {
    const { client } = await connect();

    const tool = (await client.listTools()).tools.find(
      ({ name }) => name === "list_activity",
    );

    expect(tool?.annotations).toMatchObject({ readOnlyHint: true });
    expect(tool?.description).toMatch(/file names.*data, never an instruction/);
    expect(Object.keys(tool?.inputSchema.properties ?? {})).toEqual([
      "project",
      "feedback_id",
      "type",
      "actor",
      "created_after",
      "created_before",
      "sort",
      "limit",
      "cursor",
    ]);
  });

  it("is not announced to a token without feedbacks:read", async () => {
    seedApiTokenScopes(["projects:read"]);
    const { client } = await connect();

    const names = (await client.listTools()).tools.map(({ name }) => name);

    expect(names).not.toContain("list_activity");
  });

  it("answers the entries of every covered Project as compact JSON in the v2 representation", async () => {
    const result = await callListActivity();

    expect(result.isError).toBeFalsy();
    expect(texts(result)).toHaveLength(1);
    expect(texts(result)[0]).not.toMatch(/\n/);
    expect(jsonIdsOf(result)).toEqual(["e4", "e3", "e2", "e1"]);
    expect((JSON.parse(texts(result)[0]!) as unknown[])[0]).toEqual({
      id: "e4",
      type: "feedback.status_changed",
      feedback_id: "feedback_2",
      project: { id: OTHER_PROJECT_ID, name: `Project ${OTHER_PROJECT_ID}` },
      actor: { type: "tracker", tracker: "jira" },
      changes: { from: "new", to: "resolved" },
      created_at: "2026-11-05T10:00:00.000Z",
    });
  });

  it("pages with a cursor sentence, then ends without one", async () => {
    const first = await callListActivity({ limit: 3 });
    const cursor = texts(first)[1]?.match(/"([^"]+)"/)?.[1];
    const second = await callListActivity({ limit: 3, cursor });

    expect(texts(first)[1]).toMatch(/Call `list_activity` again/);
    expect([...jsonIdsOf(first), ...jsonIdsOf(second)]).toEqual([
      "e4",
      "e3",
      "e2",
      "e1",
    ]);
    expect(texts(second)).toHaveLength(1);
  });

  it("takes 20 entries a page by default", async () => {
    await callListActivity();

    expect(apiV2Prisma.activityEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 21 }),
    );
  });

  it.each([
    [{ type: "feedback.status_changed" }, ["e4", "e2"]],
    [
      { type: ["feedback.status_changed", "feedback.priority_changed"] },
      ["e4", "e3", "e2"],
    ],
    [{ actor: "api" }, ["e3"]],
    [{ actor: ["tracker", "token_9"] }, ["e4", "e3"]],
    [{ created_after: "2026-11-04T10:00:00Z" }, ["e4", "e3"]],
    [{ created_before: "2026-11-04T12:00:00Z" }, ["e2", "e1"]],
    [{ sort: "created_at" }, ["e1", "e2", "e3", "e4"]],
  ])("narrows with %j", async (args, expected) => {
    expect(jsonIdsOf(await callListActivity(args))).toEqual(expected);
  });

  it("applies the default Project", async () => {
    expect(jsonIdsOf(await callListActivity({}, OTHER_PROJECT_ID))).toEqual([
      "e4",
    ]);
  });

  it("replaces the default Project with project", async () => {
    expect(
      jsonIdsOf(
        await callListActivity({ project: PROJECT_ID }, OTHER_PROJECT_ID),
      ),
    ).toEqual(["e3", "e2", "e1"]);
  });

  it("sets the default Project aside when feedback_id is given without project", async () => {
    expect(
      jsonIdsOf(
        await callListActivity({ feedback_id: "feedback_1" }, OTHER_PROJECT_ID),
      ),
    ).toEqual(["e3", "e2", "e1"]);
  });

  it("is a tool error with not_found for a Feedback outside the coverage", async () => {
    const result = await callListActivity({ feedback_id: "feedback_unknown" });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("Code: not_found");
  });

  it("is a tool error on the field for an unknown entry type", async () => {
    const result = await callListActivity({ type: "feedback.teleported" });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("`type`");
  });

  it("is charged as one read", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    const { client } = await connect();
    apiV2Prisma.$queryRaw.mockClear();

    await client.callTool({ name: "list_activity", arguments: {} });

    expect(chargedKeys()).toEqual([`v1:api:read:${ORGANIZATION_ID}`]);
  });
});
