import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN,
  apiTokenRow,
  apiV2Prisma,
  feedbackRow,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  projectRow,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
  seedFeedbacks,
  seedProjects,
  seedVideos,
  videoRow,
} from "../api-v2-test-doubles";
import {
  connect,
  feedbackIdsOf,
  jsonIdsOf,
  responses,
  texts,
} from "./mcp-test-client";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn(async () => "https://assets.example.test/signed"),
}));

beforeEach(() => {
  resetApiV2Doubles();
  responses.length = 0;
});

describe("The default Project", () => {
  beforeEach(() => {
    seedApiTokenScopes(["feedbacks:read", "projects:read"]);
    seedFeedbacks([
      feedbackRow("a"),
      feedbackRow("b", { projectId: OTHER_PROJECT_ID }),
    ]);
    seedVideos([
      videoRow("v1"),
      videoRow("v2", { projectId: OTHER_PROJECT_ID }),
    ]);
    seedProjects([projectRow(PROJECT_ID), projectRow(OTHER_PROJECT_ID)]);
  });

  it.each([
    ["its id", OTHER_PROJECT_ID],
    ["its public ID", "proj_public_2"],
  ])("narrows both lists when set by %s", async (_case, defaultProject) => {
    const { client } = await connect({ defaultProject });

    const feedbacks = await client.callTool({ name: "list_feedbacks" });
    const videos = await client.callTool({ name: "list_videos" });

    expect(feedbackIdsOf(feedbacks)).toEqual(["b"]);
    expect(jsonIdsOf(videos)).toEqual(["v2"]);
  });

  it("gives way to a call that names a Project", async () => {
    const { client } = await connect({ defaultProject: OTHER_PROJECT_ID });

    const feedbacks = await client.callTool({
      name: "list_feedbacks",
      arguments: { project: PROJECT_ID },
    });
    const videos = await client.callTool({
      name: "list_videos",
      arguments: { project: PROJECT_ID },
    });

    expect(feedbackIdsOf(feedbacks)).toEqual(["a"]);
    expect(jsonIdsOf(videos)).toEqual(["v1"]);
  });

  it("is ignored by list_projects", async () => {
    const { client } = await connect({ defaultProject: "proj_unknown" });

    const result = await client.callTool({ name: "list_projects" });

    expect(result.isError).toBeFalsy();
    expect(
      (JSON.parse(texts(result)[0] ?? "") as { id: string }[]).length,
    ).toBe(2);
  });

  it("is a tool error naming the setting when it names no Project the caller reaches", async () => {
    seedApiToken({
      ...apiTokenRow(API_TOKEN, { chosenProjectIds: [PROJECT_ID] }),
      scopes: ["feedbacks:read"],
    });
    const { client } = await connect({ defaultProject: OTHER_PROJECT_ID });

    for (const name of ["list_feedbacks", "list_videos"]) {
      const result = await client.callTool({ name });

      expect(result.isError).toBe(true);
      const [text] = texts(result);
      expect(text).toMatch(
        new RegExp(`\\?project=${OTHER_PROJECT_ID}.*MCP server's URL`),
      );
      expect(text).toMatch(/\nCode: not_found$/);
    }
    expect(apiV2Prisma.feedback.findMany).not.toHaveBeenCalled();
  });
});
