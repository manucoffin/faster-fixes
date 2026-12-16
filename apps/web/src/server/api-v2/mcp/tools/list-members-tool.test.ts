import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiV2Prisma,
  fakeKeysetFindMany,
  ORGANIZATION_ID,
  resetApiV2Doubles,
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

function memberRow(id: string, createdAt: string) {
  return {
    id,
    organizationId: ORGANIZATION_ID,
    userId: `user_${id}`,
    role: "member",
    // The fake ignores `select`: the address is on the row so that an answer
    // holding it would show.
    user: { name: `Member ${id}`, email: `${id}@agency.test`, image: null },
    createdAt: new Date(createdAt),
    updatedAt: new Date(createdAt),
  };
}

const MEMBERS = Array.from({ length: 25 }, (_, index) =>
  memberRow(
    `member_${String(index).padStart(2, "0")}`,
    new Date(Date.UTC(2026, 10, 1 + index)).toISOString(),
  ),
);

beforeEach(() => {
  resetApiV2Doubles();
  vi.unstubAllEnvs();
  // The request budget is charged on the cloud only.
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  apiV2Prisma.member.findMany.mockImplementation(fakeKeysetFindMany(MEMBERS));
  seedApiTokenScopes(["feedbacks:read"]);
});

describe("list_members", () => {
  it("is announced, read-only, with feedbacks:read", async () => {
    const { client } = await connect();

    const { tools } = await client.listTools();

    expect(
      tools.find(({ name }) => name === "list_members")?.annotations,
    ).toMatchObject({ readOnlyHint: true });
  });

  it("is not announced without feedbacks:read", async () => {
    seedApiTokenScopes(["projects:read"]);
    const { client } = await connect();

    expect(await toolNames(client)).not.toContain("list_members");
  });

  it("answers a page of 20, newest first, with no email address, then the next cursor", async () => {
    const { client } = await connect();

    const first = await client.callTool({
      name: "list_members",
      arguments: {},
    });

    const ids = jsonIdsOf(first);
    expect(ids).toHaveLength(20);
    expect(ids[0]).toBe("member_24");
    expect(texts(first)[0]).not.toContain("@agency.test");
    const [newest] = JSON.parse(texts(first)[0] ?? "") as unknown[];
    expect(newest).toEqual({
      id: "member_24",
      user_id: "user_member_24",
      name: "Member member_24",
      role: "member",
      created_at: MEMBERS[24]?.createdAt.toISOString(),
      updated_at: MEMBERS[24]?.createdAt.toISOString(),
    });
    const cursor = /cursor` set to "([^"]+)"/.exec(texts(first)[1] ?? "")?.[1];
    expect(cursor).toBeDefined();

    const second = await client.callTool({
      name: "list_members",
      arguments: { cursor },
    });

    expect(jsonIdsOf(second)).toHaveLength(5);
    expect(texts(second)).toHaveLength(1);
    expect(chargedKeys()).toEqual([
      `v1:api:read:${ORGANIZATION_ID}`,
      `v1:api:read:${ORGANIZATION_ID}`,
    ]);
  });

  it("ignores a default Project, even one the token does not cover", async () => {
    const { client } = await connect({ defaultProject: "proj_unknown" });

    const result = await client.callTool({
      name: "list_members",
      arguments: {},
    });

    expect(result.isError).toBeFalsy();
    expect(jsonIdsOf(result)).toHaveLength(20);
  });

  it("refuses a bad cursor with invalid_cursor", async () => {
    const { client } = await connect();

    const result = await client.callTool({
      name: "list_members",
      arguments: { cursor: "not-a-cursor" },
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("Code: invalid_cursor");
  });
});
