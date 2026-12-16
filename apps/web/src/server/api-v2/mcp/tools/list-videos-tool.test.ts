import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  OTHER_PROJECT_ID,
  resetApiV2Doubles,
  seedApiTokenScopes,
  seedVideos,
  videoRow,
} from "../../api-v2-test-doubles";
import { connect, jsonIdsOf, responses, texts } from "../mcp-test-client";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

beforeEach(() => {
  resetApiV2Doubles();
  responses.length = 0;
});

describe("list_videos", () => {
  beforeEach(() => {
    seedApiTokenScopes(["feedbacks:read"]);
  });

  it("answers the Videos of every covered Project as compact JSON", async () => {
    seedVideos([
      videoRow("v1", { createdAt: "2026-11-01T00:00:00.000Z" }),
      videoRow("v2", {
        projectId: OTHER_PROJECT_ID,
        createdAt: "2026-11-02T00:00:00.000Z",
      }),
    ]);
    const { client } = await connect();

    const result = await client.callTool({ name: "list_videos" });

    expect(result.isError).toBeFalsy();
    expect(jsonIdsOf(result)).toEqual(["v2", "v1"]);
    expect(texts(result)[0]).not.toMatch(/\n/);
  });

  it("follows the pages to the end with the cursor", async () => {
    seedVideos([
      videoRow("v1", { createdAt: "2026-11-01T00:00:00.000Z" }),
      videoRow("v2", { createdAt: "2026-11-02T00:00:00.000Z" }),
    ]);
    const { client } = await connect();

    const first = await client.callTool({
      name: "list_videos",
      arguments: { limit: 1 },
    });
    const cursor = texts(first)[1]?.match(/"([^"]+)"/)?.[1];
    const second = await client.callTool({
      name: "list_videos",
      arguments: { limit: 1, cursor },
    });

    expect([...jsonIdsOf(first), ...jsonIdsOf(second)]).toEqual(["v2", "v1"]);
    expect(texts(second)).toHaveLength(1);
  });
});
