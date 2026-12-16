import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  fakeLabelTable,
  labelRow,
  ORGANIZATION_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
} from "../../api-v2-test-doubles";
import {
  chargedKeys,
  connect,
  jsonIdsOf,
  texts,
  toolNames,
} from "../mcp-test-client";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const LABELS = Array.from({ length: 25 }, (_, index) =>
  labelRow(`Label ${String(index).padStart(2, "0")}`, {
    id: `label_${String(index).padStart(2, "0")}`,
    createdAt: new Date(Date.UTC(2026, 10, 1 + index)).toISOString(),
  }),
);

beforeEach(() => {
  resetApiV2Doubles();
  vi.unstubAllEnvs();
  // The request budget is charged on the cloud only.
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  fakeLabelTable([
    ...LABELS,
    labelRow("Elsewhere", { organizationId: "organization_2" }),
  ]);
  seedApiTokenScopes(["feedbacks:read"]);
});

describe("list_labels", () => {
  it("is announced, read-only, with feedbacks:read", async () => {
    const { client } = await connect();

    const { tools } = await client.listTools();

    expect(
      tools.find(({ name }) => name === "list_labels")?.annotations,
    ).toMatchObject({ readOnlyHint: true });
  });

  it("is not announced without feedbacks:read", async () => {
    seedApiTokenScopes(["projects:read", "feedbacks:update_status"]);
    const { client } = await connect();

    expect(await toolNames(client)).not.toContain("list_labels");
  });

  it("answers a page of 20 of the Organization's Labels, newest first, then the next cursor", async () => {
    const { client } = await connect();

    const first = await client.callTool({ name: "list_labels", arguments: {} });

    const ids = jsonIdsOf(first);
    expect(ids).toHaveLength(20);
    expect(ids[0]).toBe("label_24");
    const [newest] = JSON.parse(texts(first)[0] ?? "") as unknown[];
    expect(newest).toEqual({
      id: "label_24",
      name: "Label 24",
      color: "red",
      created_at: LABELS[24]?.createdAt.toISOString(),
      updated_at: LABELS[24]?.createdAt.toISOString(),
    });
    const cursor = /cursor` set to "([^"]+)"/.exec(texts(first)[1] ?? "")?.[1];
    expect(cursor).toBeDefined();

    const second = await client.callTool({
      name: "list_labels",
      arguments: { cursor },
    });

    expect(jsonIdsOf(second)).toHaveLength(5);
    expect(jsonIdsOf(second)).not.toContain("label_elsewhere");
    expect(texts(second)).toHaveLength(1);
    expect(chargedKeys()).toEqual([
      `v1:api:read:${ORGANIZATION_ID}`,
      `v1:api:read:${ORGANIZATION_ID}`,
    ]);
  });

  it("reads them all with limit 100, oldest first with sort created_at", async () => {
    const { client } = await connect();

    const result = await client.callTool({
      name: "list_labels",
      arguments: { limit: 100, sort: "created_at" },
    });

    const ids = jsonIdsOf(result);
    expect(ids).toHaveLength(25);
    expect(ids[0]).toBe("label_00");
  });

  it("gives the same list to a token restricted to some Projects", async () => {
    seedApiToken({
      ...apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }),
      scopes: ["feedbacks:read"],
    });
    const { client } = await connect();

    const result = await client.callTool({
      name: "list_labels",
      arguments: { limit: 100 },
    });

    expect(jsonIdsOf(result)).toHaveLength(25);
  });

  it("ignores a default Project, even one the token does not cover", async () => {
    const { client } = await connect({ defaultProject: "proj_unknown" });

    const result = await client.callTool({
      name: "list_labels",
      arguments: {},
    });

    expect(result.isError).toBeFalsy();
    expect(jsonIdsOf(result)).toHaveLength(20);
  });

  it("refuses a bad cursor with invalid_cursor", async () => {
    const { client } = await connect();

    const result = await client.callTool({
      name: "list_labels",
      arguments: { cursor: "not-a-cursor" },
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("Code: invalid_cursor");
  });
});
