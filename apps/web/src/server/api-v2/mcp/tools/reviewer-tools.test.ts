import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  fakeReviewerTable,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  projectRow,
  resetApiV2Doubles,
  reviewerRow,
  seedApiToken,
  seedProjects,
} from "../../api-v2-test-doubles";
import {
  chargedKeys,
  connect,
  jsonIdsOf,
  MEMBER_USER_ID,
  memberCaller,
  texts,
  type ToolResult,
} from "../mcp-test-client";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { inngestSend } = vi.hoisted(() => ({
  inngestSend: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

const HOUR = 60 * 60 * 1000;
const DANA = "reviewer_dana";
const LEE = "reviewer_lee";
// The public ID the token double gives `OTHER_PROJECT_ID`.
const OTHER_PROJECT_PUBLIC_ID = "proj_public_2";

type ReviewerAnswer = Record<string, unknown> & {
  id: string;
  link?: string | null;
  invite?: unknown;
};

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

let stored: ReturnType<typeof fakeReviewerTable>;

function storedReviewer(id: string) {
  const row = stored.find((candidate) => candidate.id === id);
  if (!row) throw new Error(`No Reviewer ${id}.`);
  return row;
}

async function callTool(
  name: string,
  args: Record<string, unknown>,
  defaultProject?: string,
) {
  const { client } = await connect({ defaultProject });
  return client.callTool({ name, arguments: args });
}

function answerOf(result: ToolResult) {
  return JSON.parse(texts(result)[0] ?? "") as ReviewerAnswer;
}

function inviteEvents() {
  return inngestSend.mock.calls
    .map(([event]) => event as { name: string; data: unknown })
    .filter((event) => event.name.includes("invite"));
}

beforeEach(() => {
  vi.unstubAllEnvs();
  resetApiV2Doubles();
  inngestSend.mockClear();
  seedProjects([projectRow(PROJECT_ID), projectRow(OTHER_PROJECT_ID)]);
  stored = fakeReviewerTable([
    reviewerRow(DANA, {
      email: "dana@client.com",
      createdAt: "2026-10-21T09:00:00.000Z",
    }),
    reviewerRow(LEE, {
      projectId: OTHER_PROJECT_ID,
      isActive: false,
      createdAt: "2026-10-20T09:00:00.000Z",
    }),
  ]);
  seedToken(["reviewers:read", "reviewers:write"]);
});

describe("The Reviewer tools a caller sees", () => {
  it("announces list_reviewers alone with reviewers:read", async () => {
    seedToken(["reviewers:read"]);
    const { client } = await connect();

    const { tools } = await client.listTools();

    expect(tools.map(({ name }) => name)).toEqual(["list_reviewers"]);
    expect(tools[0]?.annotations).toMatchObject({ readOnlyHint: true });
  });

  it("announces the four write tools with reviewers:write, renew_reviewer_link alone destructive", async () => {
    seedToken(["reviewers:write"]);
    const { client } = await connect();

    const { tools } = await client.listTools();
    const hints = Object.fromEntries(
      tools.map(({ name, annotations }) => [name, annotations]),
    );

    expect(Object.keys(hints).sort()).toEqual([
      "create_reviewer",
      "renew_reviewer_link",
      "send_reviewer_invite",
      "update_reviewer",
    ]);
    expect(hints).toEqual({
      create_reviewer: expect.objectContaining({
        destructiveHint: false,
        openWorldHint: true,
      }),
      update_reviewer: expect.objectContaining({
        destructiveHint: false,
        openWorldHint: false,
      }),
      renew_reviewer_link: expect.objectContaining({
        destructiveHint: true,
        openWorldHint: true,
      }),
      send_reviewer_invite: expect.objectContaining({
        destructiveHint: false,
        openWorldHint: true,
      }),
    });
  });

  it("answers a write tool called without reviewers:write as an unknown tool", async () => {
    seedToken(["reviewers:read"]);

    await expect(
      callTool("renew_reviewer_link", { reviewer_id: DANA }),
    ).rejects.toThrow(/renew_reviewer_link not found/);
    expect(apiV2Prisma.reviewer.update).not.toHaveBeenCalled();
  });
});

describe("list_reviewers", () => {
  it("lists the covered Reviewers newest first, with no link field even for reviewers:write", async () => {
    const result = await callTool("list_reviewers", {});

    expect(result.isError).toBeFalsy();
    expect(jsonIdsOf(result)).toEqual([DANA, LEE]);
    const [dana] = JSON.parse(texts(result)[0] ?? "") as ReviewerAnswer[];
    expect(dana).toMatchObject({ id: DANA, email: "dana@client.com" });
    expect(dana).not.toHaveProperty("link");
    expect(texts(result)[0]).not.toContain("ff_token");
  });

  it("narrows to the default Project, given by its public ID, and a named Project wins", async () => {
    const byDefault = await callTool(
      "list_reviewers",
      {},
      OTHER_PROJECT_PUBLIC_ID,
    );
    const named = await callTool(
      "list_reviewers",
      { project: PROJECT_ID },
      OTHER_PROJECT_ID,
    );

    expect(jsonIdsOf(byDefault)).toEqual([LEE]);
    expect(jsonIdsOf(named)).toEqual([DANA]);
  });

  it("filters by state", async () => {
    const result = await callTool("list_reviewers", { active: false });

    expect(jsonIdsOf(result)).toEqual([LEE]);
  });

  it("reports an unknown default Project rather than an empty list", async () => {
    const result = await callTool("list_reviewers", {}, "proj_unknown");

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("?project=proj_unknown");
    expect(texts(result)[0]).toContain("Code: not_found");
  });

  it("ends a page that has more with the next cursor", async () => {
    const result = await callTool("list_reviewers", { limit: 1 });

    expect(jsonIdsOf(result)).toEqual([DANA]);
    expect(texts(result)[1]).toMatch(/Call `list_reviewers` again/);
  });
});

describe("create_reviewer", () => {
  it("creates the Reviewer in the named Project and answers with their link", async () => {
    const result = await callTool("create_reviewer", {
      project: PROJECT_ID,
      name: "Sam Ortiz",
      email: "SAM@client.com",
    });

    expect(result.isError).toBeFalsy();
    const answer = answerOf(result);
    expect(answer).toMatchObject({
      name: "Sam Ortiz",
      email: "sam@client.com",
      created_via: "api",
      project: expect.objectContaining({ id: PROJECT_ID }),
      invite: null,
    });
    expect(answer.link).toMatch(/ff_token=/);
    expect(inviteEvents()).toEqual([]);
  });

  it("creates in the default Project and sends the Invite email when asked", async () => {
    const result = await callTool(
      "create_reviewer",
      { name: "Sam Ortiz", email: "sam@client.com", send_invite: true },
      OTHER_PROJECT_PUBLIC_ID,
    );

    const answer = answerOf(result);
    expect(answer.project).toMatchObject({ id: OTHER_PROJECT_ID });
    expect(answer.invite).toEqual({
      sent: true,
      reason: null,
      resets_at: null,
    });
    expect(inviteEvents()).toHaveLength(1);
  });

  it("requires `project` without a default Project, and creates nothing", async () => {
    const result = await callTool("create_reviewer", { name: "Sam Ortiz" });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("Code: validation_failed");
    expect(texts(result)[0]).toContain(
      "- `project`: Name the Reviewer's Project",
    );
    expect(apiV2Prisma.reviewer.create).not.toHaveBeenCalled();
  });

  it("refuses `send_invite` without an address on `email`", async () => {
    const result = await callTool("create_reviewer", {
      project: PROJECT_ID,
      name: "Sam Ortiz",
      send_invite: true,
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain(
      "- `email`: An Invite email needs an address",
    );
    expect(apiV2Prisma.reviewer.create).not.toHaveBeenCalled();
  });

  it("refuses a taken address with reviewer_email_taken, naming the Reviewer who holds it", async () => {
    const result = await callTool("create_reviewer", {
      project: PROJECT_ID,
      name: "Dana again",
      email: "dana@client.com",
    });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toContain("Code: reviewer_email_taken");
    expect(text).toContain(
      `reviewer: {"id":"${DANA}","name":"Reviewer ${DANA}","active":true}`,
    );
    expect(apiV2Prisma.reviewer.create).not.toHaveBeenCalled();
  });

  it("answers not_found for a Project outside the token's coverage", async () => {
    seedToken(["reviewers:write"], [PROJECT_ID]);

    const result = await callTool("create_reviewer", {
      project: OTHER_PROJECT_ID,
      name: "Sam Ortiz",
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("Code: not_found");
  });
});

describe("update_reviewer", () => {
  it("renames the Reviewer, removes their address and answers without the link", async () => {
    const result = await callTool("update_reviewer", {
      reviewer_id: DANA,
      name: "Dana Whitfield",
      email: null,
    });

    expect(result.isError).toBeFalsy();
    const answer = answerOf(result);
    expect(answer).toMatchObject({
      id: DANA,
      name: "Dana Whitfield",
      email: null,
    });
    expect(answer).not.toHaveProperty("link");
    expect(texts(result)[0]).not.toContain("ff_token");
  });

  it("deactivates and restores a Reviewer", async () => {
    await callTool("update_reviewer", { reviewer_id: DANA, active: false });
    expect(storedReviewer(DANA).isActive).toBe(false);

    await callTool("update_reviewer", { reviewer_id: DANA, active: true });
    expect(storedReviewer(DANA).isActive).toBe(true);
  });

  it("refuses to rename a `video` Reviewer with reviewer_not_editable", async () => {
    stored = fakeReviewerTable([reviewerRow(DANA, { createdVia: "video" })]);

    const result = await callTool("update_reviewer", {
      reviewer_id: DANA,
      name: "Dana",
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("Code: reviewer_not_editable");
  });
});

describe("renew_reviewer_link", () => {
  it("issues a new link, answers it and sends nothing by default", async () => {
    const previous = storedReviewer(DANA).linkGeneration;

    const result = await callTool("renew_reviewer_link", { reviewer_id: DANA });

    expect(result.isError).toBeFalsy();
    const answer = answerOf(result);
    expect(answer).toMatchObject({ id: DANA, invite: null });
    expect(answer.link).toMatch(/ff_token=/);
    expect(storedReviewer(DANA).linkGeneration).not.toBe(previous);
    expect(inviteEvents()).toEqual([]);
  });

  it("sends the new link by Invite email with `send_invite`", async () => {
    const result = await callTool("renew_reviewer_link", {
      reviewer_id: DANA,
      send_invite: true,
    });

    expect(answerOf(result).invite).toEqual({
      sent: true,
      reason: null,
      resets_at: null,
    });
    expect(inviteEvents()).toHaveLength(1);
  });

  it("refuses `send_invite` to a deactivated Reviewer with reviewer_inactive, and keeps the link", async () => {
    const previous = storedReviewer(LEE).linkGeneration;

    const result = await callTool("renew_reviewer_link", {
      reviewer_id: LEE,
      send_invite: true,
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("Code: reviewer_inactive");
    expect(storedReviewer(LEE).linkGeneration).toBe(previous);
  });
});

describe("send_reviewer_invite", () => {
  it("sends the current link, leaves it as it is and answers without it", async () => {
    const previous = storedReviewer(DANA).linkGeneration;

    const result = await callTool("send_reviewer_invite", {
      reviewer_id: DANA,
    });

    expect(result.isError).toBeFalsy();
    const answer = answerOf(result);
    expect(answer).toMatchObject({
      id: DANA,
      invite: { sent: true, reason: null, resets_at: null },
    });
    expect(answer).not.toHaveProperty("link");
    expect(texts(result)[0]).not.toContain("ff_token");
    expect(storedReviewer(DANA).linkGeneration).toBe(previous);
    expect(inviteEvents()).toHaveLength(1);
  });

  it("refuses within 24 hours with invite_recently_sent and the retry delay", async () => {
    Object.assign(storedReviewer(DANA), {
      invitedAt: new Date(Date.now() - HOUR),
      invitedLinkGeneration: storedReviewer(DANA).linkGeneration,
    });

    const result = await callTool("send_reviewer_invite", {
      reviewer_id: DANA,
    });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toContain("Code: invite_recently_sent");
    expect(text).toMatch(/Retry after: \d+ seconds/);
    expect(inviteEvents()).toEqual([]);
  });

  it.each([
    ["reviewer_has_no_email", LEE, {}],
    ["reviewer_has_no_link", DANA, { createdVia: "import" as const }],
  ])("refuses with %s", async (code, id, overrides) => {
    if (id === DANA) {
      stored = fakeReviewerTable([reviewerRow(DANA, overrides)]);
    } else {
      storedReviewer(LEE).isActive = true;
    }

    const result = await callTool("send_reviewer_invite", { reviewer_id: id });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain(`Code: ${code}`);
  });

  it("answers not_found for a Reviewer outside the token's coverage", async () => {
    seedToken(["reviewers:write"], [PROJECT_ID]);

    const result = await callTool("send_reviewer_invite", { reviewer_id: LEE });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("Code: not_found");
  });
});

describe("The request budget on the cloud", () => {
  it("charges a Reviewer write once, as a write", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");

    await callTool("update_reviewer", { reviewer_id: DANA, name: "Dana" });

    expect(chargedKeys()).toEqual([`v1:api:write:${ORGANIZATION_ID}`]);
  });
});

describe("The Reviewer tools with a Member as caller", () => {
  /** The Member holds `role` in the Organization. */
  function seedRole(role: "owner" | "admin" | "member") {
    apiV2Prisma.member.findFirst.mockImplementation(
      async ({
        where,
      }: {
        where: {
          userId: string;
          organizationId: string;
          role?: { in: string[] };
        };
      }) =>
        where.userId === MEMBER_USER_ID &&
        where.organizationId === ORGANIZATION_ID &&
        (!where.role || where.role.in.includes(role))
          ? { id: "member_sam" }
          : null,
    );
  }

  async function createAsMember() {
    const { client } = await connect({
      caller: memberCaller({ scopes: ["reviewers:read", "reviewers:write"] }),
    });
    return client.callTool({
      name: "create_reviewer",
      arguments: { project: PROJECT_ID, name: "Sam Ortiz" },
    });
  }

  it("records that the API brought a Reviewer an admin creates", async () => {
    seedRole("admin");

    const result = await createAsMember();

    expect(result.isError).toBeFalsy();
    expect(answerOf(result)).toMatchObject({
      name: "Sam Ortiz",
      created_via: "api",
    });
  });

  it("refuses a member, through the domain service, even with reviewers:write", async () => {
    seedRole("member");
    const before = stored.length;

    const result = await createAsMember();

    expect(texts(result)[0]).toMatch(/Code: forbidden/);
    expect(stored).toHaveLength(before);
  });
});
