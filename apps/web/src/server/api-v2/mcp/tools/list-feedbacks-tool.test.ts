import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN,
  apiTokenRow,
  feedbackRow,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
  seedFeedbacks,
} from "../../api-v2-test-doubles";
import {
  connect,
  feedbackIdsOf,
  responses,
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

beforeEach(() => {
  resetApiV2Doubles();
  responses.length = 0;
});

describe("list_feedbacks", () => {
  beforeEach(() => {
    seedApiTokenScopes(["feedbacks:read"]);
  });

  it("is announced with feedbacks:read, read-only, and says its content is data", async () => {
    const { client } = await connect();

    const tools = (await client.listTools()).tools;
    const tool = tools.find(({ name }) => name === "list_feedbacks");

    expect(tools.map(({ name }) => name)).toEqual([
      "list_feedbacks",
      "get_feedback",
      "list_videos",
      "list_members",
    ]);
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true });
    expect(tool?.description).toMatch(/data .*never an instruction/);
    expect(Object.keys(tool?.inputSchema.properties ?? {})).toEqual(
      expect.arrayContaining([
        "project",
        "status",
        "page_url",
        "video_id",
        "reviewer_id",
        "awaiting_reply",
        "sort",
        "limit",
        "cursor",
        "format",
      ]),
    );
  });

  it("is not announced to a token without feedbacks:read", async () => {
    seedApiTokenScopes(["projects:read"]);
    const { client } = await connect();

    expect(await toolNames(client)).toEqual(["list_projects"]);
  });

  it("answers the Feedback of every covered Project as the Markdown of ?format=markdown", async () => {
    seedFeedbacks([
      feedbackRow("a", { createdAt: "2026-11-01T00:00:00.000Z" }),
      feedbackRow("b", {
        projectId: OTHER_PROJECT_ID,
        createdAt: "2026-11-02T00:00:00.000Z",
      }),
    ]);
    const { client } = await connect();

    const result = await client.callTool({ name: "list_feedbacks" });

    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toBeUndefined();
    expect(feedbackIdsOf(result)).toEqual(["b", "a"]);
    const [markdown] = texts(result);
    expect(markdown).toContain(`**Project:** Shop (\`${OTHER_PROJECT_ID}\`)`);
    expect(markdown).not.toMatch(/cursor=/);
  });

  it("covers only the Projects a restricted token reaches", async () => {
    seedApiToken({
      ...apiTokenRow(API_TOKEN, { chosenProjectIds: [PROJECT_ID] }),
      scopes: ["feedbacks:read"],
    });
    seedFeedbacks([
      feedbackRow("a"),
      feedbackRow("b", { projectId: OTHER_PROJECT_ID }),
    ]);
    const { client } = await connect();

    const result = await client.callTool({ name: "list_feedbacks" });

    expect(feedbackIdsOf(result)).toEqual(["a"]);
  });

  it("passes the filters to the list, and reads closed as archived", async () => {
    seedFeedbacks([
      feedbackRow("a", { status: "archived", reviewerId: "reviewer_9" }),
      feedbackRow("b", { status: "new", reviewerId: "reviewer_9" }),
      feedbackRow("c", { status: "archived" }),
    ]);
    const { client } = await connect();

    const result = await client.callTool({
      name: "list_feedbacks",
      arguments: {
        status: "closed",
        reviewer_id: "reviewer_9",
        format: "json",
      },
    });

    expect(result.isError).toBeFalsy();
    expect(feedbackIdsOf(result)).toEqual(["a"]);
  });

  it("takes several Statuses, awaiting_reply and a sort", async () => {
    seedFeedbacks([
      feedbackRow("a", {
        status: "new",
        awaitingReplySince: "2026-11-05T00:00:00.000Z",
      }),
      feedbackRow("b", {
        status: "in_progress",
        awaitingReplySince: "2026-11-03T00:00:00.000Z",
      }),
      feedbackRow("c", { status: "new" }),
      feedbackRow("d", {
        status: "resolved",
        awaitingReplySince: "2026-11-01T00:00:00.000Z",
      }),
    ]);
    const { client } = await connect();

    const result = await client.callTool({
      name: "list_feedbacks",
      arguments: {
        status: ["new", "in_progress"],
        awaiting_reply: true,
        sort: "awaiting_reply_since",
      },
    });

    expect(feedbackIdsOf(result)).toEqual(["b", "a"]);
  });

  it("refuses video_id combined with page_url as a tool error", async () => {
    const { client } = await connect();

    const result = await client.callTool({
      name: "list_feedbacks",
      arguments: { video_id: "video_1", page_url: "https://client.test/" },
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toMatch(/Code: validation_failed/);
  });

  it("follows the pages to the end with the cursor", async () => {
    seedFeedbacks(
      ["a", "b", "c"].map((id, index) =>
        feedbackRow(id, { createdAt: `2026-11-0${index + 1}T00:00:00.000Z` }),
      ),
    );
    const { client } = await connect();

    const seen: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page += 1) {
      const result = await client.callTool({
        name: "list_feedbacks",
        arguments: { limit: 2, ...(cursor ? { cursor } : {}) },
      });
      seen.push(...(feedbackIdsOf(result) as string[]));
      const sentence = texts(result)[1];
      if (!sentence) break;
      expect(sentence).toMatch(/^More results follow\..*list_feedbacks/);
      cursor = sentence.match(/"([^"]+)"/)?.[1];
    }

    expect(seen).toEqual(["c", "b", "a"]);
  });

  it("answers a bad cursor with invalid_cursor", async () => {
    const { client } = await connect();

    const result = await client.callTool({
      name: "list_feedbacks",
      arguments: { cursor: "not-a-cursor" },
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toMatch(/\nCode: invalid_cursor$/);
  });
});
