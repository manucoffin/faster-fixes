import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  fakeKeysetFindMany,
  ORGANIZATION_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

type MemberRowOverrides = {
  organizationId?: string;
  role?: string;
  createdAt?: string;
  /** Omitted → the creation instant. */
  updatedAt?: string;
};

function memberRow(
  id: string,
  {
    organizationId = ORGANIZATION_ID,
    role = "member",
    createdAt = "2026-11-04T09:00:00.000Z",
    updatedAt,
  }: MemberRowOverrides = {},
) {
  return {
    id,
    organizationId,
    userId: `user_${id}`,
    role,
    // The fake ignores `select`: the address and the photo are on the row so
    // that an answer holding them would show.
    user: {
      name: `Member ${id}`,
      email: `${id}@agency.test`,
      image: `https://avatars.test/${id}.png`,
    },
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt ?? createdAt),
  };
}

function seedMembers(rows: ReturnType<typeof memberRow>[]) {
  apiV2Prisma.member.findMany.mockImplementation(fakeKeysetFindMany(rows));
}

type ListBody = {
  data: Record<string, unknown>[];
  next_cursor: string | null;
};

async function list(query = "") {
  const response = await apiV2App.fetch(apiV2Request(`/members${query}`));
  return { response, body: (await response.json()) as ListBody };
}

async function problemOf(query: string) {
  const response = await apiV2App.fetch(apiV2Request(`/members${query}`));
  const body = (await response.json()) as {
    code: string;
    errors?: { pointer: string; code: string }[];
  };
  return { status: response.status, ...body };
}

const ids = (body: ListBody) => body.data.map(({ id }) => id);

beforeEach(() => {
  resetApiV2Doubles();
});

describe("GET /api/v2/members", () => {
  it("answers { data, next_cursor } newest first, each Member with id, user_id, name, role and timestamps", async () => {
    seedMembers([
      memberRow("a", {
        role: "owner",
        createdAt: "2026-11-01T00:00:00.000Z",
      }),
      memberRow("b", {
        role: "admin",
        createdAt: "2026-11-03T00:00:00.000Z",
        updatedAt: "2026-11-05T00:00:00.000Z",
      }),
      memberRow("c", { createdAt: "2026-11-02T00:00:00.000Z" }),
    ]);

    const { response, body } = await list();

    expect(response.status).toBe(200);
    expect(Object.keys(body)).toEqual(["data", "next_cursor"]);
    expect(ids(body)).toEqual(["b", "c", "a"]);
    expect(body.next_cursor).toBeNull();
    expect(body.data[0]).toEqual({
      id: "b",
      user_id: "user_b",
      name: "Member b",
      role: "admin",
      created_at: "2026-11-03T00:00:00.000Z",
      updated_at: "2026-11-05T00:00:00.000Z",
    });
  });

  it("returns no email address and no photo", async () => {
    seedMembers([memberRow("a")]);

    const { body } = await list();
    const text = JSON.stringify(body);

    expect(text).not.toContain("a@agency.test");
    expect(text).not.toContain("avatars.test");
  });

  it("holds no Member of another Organization", async () => {
    seedMembers([
      memberRow("ours"),
      memberRow("theirs", { organizationId: "organization_2" }),
    ]);

    expect(ids((await list()).body)).toEqual(["ours"]);
  });

  it("is the same list for a token restricted to some Projects", async () => {
    seedMembers([memberRow("a"), memberRow("b")]);
    const everyProject = ids((await list()).body);

    seedApiToken(apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }));
    const restricted = ids((await list()).body);

    expect(restricted).toEqual(everyProject);
    expect(restricted).toHaveLength(2);
  });

  it("pages through Members sharing a timestamp without skipping or repeating one", async () => {
    seedMembers(["a", "b", "c"].map((id) => memberRow(id)));

    const first = await list("?limit=2");
    expect(ids(first.body)).toEqual(["c", "b"]);
    const second = await list(`?limit=2&cursor=${first.body.next_cursor}`);

    expect(ids(second.body)).toEqual(["a"]);
    expect(second.body.next_cursor).toBeNull();
  });

  it("sorts by updated_at ascending", async () => {
    seedMembers([
      memberRow("late", { updatedAt: "2026-11-09T00:00:00.000Z" }),
      memberRow("early", { updatedAt: "2026-11-05T00:00:00.000Z" }),
    ]);

    expect(ids((await list("?sort=updated_at")).body)).toEqual([
      "early",
      "late",
    ]);
  });

  it("answers 400 to a cursor reused with another sort", async () => {
    seedMembers(["a", "b"].map((id) => memberRow(id)));
    const { body } = await list("?limit=1");

    expect(
      await problemOf(`?sort=created_at&cursor=${body.next_cursor}`),
    ).toMatchObject({ status: 400, code: "invalid_cursor" });
  });

  it("answers 400 naming an unknown query parameter", async () => {
    expect(await problemOf("?project=project_1")).toMatchObject({
      status: 400,
      code: "validation_failed",
      errors: [
        expect.objectContaining({ pointer: "?project", code: "unknown_field" }),
      ],
    });
  });

  it("answers 403 insufficient_scope to a token without feedbacks:read", async () => {
    seedApiTokenScopes(["projects:read"]);

    expect(await problemOf("")).toMatchObject({
      status: 403,
      code: "insufficient_scope",
    });
  });
});
