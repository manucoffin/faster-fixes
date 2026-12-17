import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Prisma,
  commentRows,
  fakeCommentTable,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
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

// A Reply's email is scheduled through the `reviewer/notification.requested` event.
const { inngestSend } = vi.hoisted(() => ({ inngestSend: vi.fn() }));
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

function sentEventNames() {
  return inngestSend.mock.calls.map(
    (call) => (call[0] as { name: string }).name,
  );
}

const FEEDBACK_ID = "feedback_1";
const OTHER_PROJECT_FEEDBACK_ID = "feedback_2";

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

async function callTool(name: string, args: Record<string, unknown>) {
  const { client } = await connect();
  return client.callTool({
    name,
    arguments: { feedback_id: FEEDBACK_ID, ...args },
  });
}

function commentOf(result: Awaited<ReturnType<typeof callTool>>) {
  return JSON.parse(texts(result)[0] ?? "") as Record<string, unknown>;
}

/** Whether a write ended Awaiting reply on the Feedback. */
function endedAwaitingReply() {
  return apiV2Prisma.feedback.updateMany.mock.calls.some((call) => {
    const [args] = call as [{ data: { awaitingReplySince?: unknown } }];
    return (
      "awaitingReplySince" in args.data && args.data.awaitingReplySince === null
    );
  });
}

beforeEach(() => {
  resetApiV2Doubles();
  vi.unstubAllEnvs();
  inngestSend.mockReset().mockResolvedValue(undefined);
  fakeCommentTable({
    [FEEDBACK_ID]: PROJECT_ID,
    [OTHER_PROJECT_FEEDBACK_ID]: OTHER_PROJECT_ID,
  });
  apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "Release bot" });
  seedToken(["comments:write", "comments:reply"]);
});

describe("The Comment tools a caller sees", () => {
  it("announces add_internal_note alone with comments:write", async () => {
    seedToken(["comments:write"]);
    const { client } = await connect();

    expect(await toolNames(client)).toEqual(["add_internal_note"]);
  });

  it("announces reply_to_reviewer, open world, with comments:write and comments:reply", async () => {
    const { client } = await connect();

    const { tools } = await client.listTools();

    expect(tools.map(({ name }) => name).sort()).toEqual([
      "add_internal_note",
      "reply_to_reviewer",
    ]);
    expect(
      tools.find(({ name }) => name === "reply_to_reviewer")?.annotations,
    ).toMatchObject({ readOnlyHint: false, openWorldHint: true });
    expect(
      tools.find(({ name }) => name === "add_internal_note")?.annotations,
    ).toMatchObject({ readOnlyHint: false, openWorldHint: false });
  });

  it("announces neither with comments:reply alone", async () => {
    seedToken(["comments:reply"]);
    const { client } = await connect();

    expect(await toolNames(client)).toEqual([]);
  });

  it("answers reply_to_reviewer as an unknown tool to a token without comments:reply, and stores nothing", async () => {
    seedToken(["comments:write"]);

    await expect(
      callTool("reply_to_reviewer", { body: "Which browser?" }),
    ).rejects.toThrow(/reply_to_reviewer not found/);
    expect(commentRows).toHaveLength(0);
  });
});

describe("add_internal_note", () => {
  it("creates an Internal note written by the API token and answers it as JSON", async () => {
    const result = await callTool("add_internal_note", {
      body: "Fixed in `save.ts`.",
    });

    expect(result.isError).toBeFalsy();
    expect(commentOf(result)).toMatchObject({
      feedback_id: FEEDBACK_ID,
      visibility: "internal",
      body: "Fixed in `save.ts`.",
      author: { type: "api", token: { id: API_TOKEN_ID, name: "Release bot" } },
      notified_at: null,
    });
    expect(texts(result)[0]).not.toMatch(/\n/);
    expect(commentRows).toHaveLength(1);
  });

  it("leaves Awaiting reply as it was and emails no one", async () => {
    await callTool("add_internal_note", { body: "Looked into it." });

    expect(endedAwaitingReply()).toBe(false);
    // Announced for Webhook endpoints, and no Reviewer notification.
    expect(sentEventNames()).toEqual(["comment/created"]);
  });

  it("takes no visibility: it is always an Internal note", async () => {
    const result = await callTool("add_internal_note", {
      body: "Hello.",
      visibility: "reviewer",
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toMatch(/`visibility`: /);
    expect(commentRows).toHaveLength(0);
  });

  it("is charged as one write", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    const { client } = await connect();
    apiV2Prisma.$queryRaw.mockClear();

    await client.callTool({
      name: "add_internal_note",
      arguments: { feedback_id: FEEDBACK_ID, body: "Noted." },
    });

    expect(chargedKeys()).toEqual([`v1:api:write:${ORGANIZATION_ID}`]);
  });
});

describe("reply_to_reviewer", () => {
  it("creates a Reply, ends Awaiting reply and schedules the Reviewer's email", async () => {
    const result = await callTool("reply_to_reviewer", {
      body: "Which browser do you use?",
    });

    expect(result.isError).toBeFalsy();
    expect(commentOf(result)).toMatchObject({
      visibility: "reviewer",
      body: "Which browser do you use?",
      author: { type: "api", token: { id: API_TOKEN_ID } },
    });
    expect(endedAwaitingReply()).toBe(true);
    expect(commentRows[0]?.notificationPending).toBe(true);
    expect(inngestSend).toHaveBeenCalledWith({
      name: "reviewer/notification.requested",
      data: { reviewerId: "reviewer_1", feedbackId: FEEDBACK_ID },
    });
  });

  it("posts the Reply without emailing the Reviewer with notify: false", async () => {
    const result = await callTool("reply_to_reviewer", {
      body: "Corrected link above.",
      notify: false,
    });

    expect(commentOf(result)).toMatchObject({
      visibility: "reviewer",
      notified_at: null,
    });
    expect(commentRows[0]?.notificationPending).toBe(false);
    // Announced for Webhook endpoints, and no Reviewer notification.
    expect(sentEventNames()).toEqual(["comment/created"]);
  });
});

describe("Refusals of both tools", () => {
  it.each(["add_internal_note", "reply_to_reviewer"])(
    "%s refuses an empty body as a tool error on the field",
    async (name) => {
      const result = await callTool(name, { body: "   " });

      expect(result.isError).toBe(true);
      const [text] = texts(result);
      expect(text).toMatch(/Code: validation_failed/);
      expect(text).toMatch(/`body`: Write a body\./);
      expect(commentRows).toHaveLength(0);
    },
  );

  it.each(["add_internal_note", "reply_to_reviewer"])(
    "%s refuses a missing body as a required field",
    async (name) => {
      const result = await callTool(name, {});

      expect(result.isError).toBe(true);
      expect(texts(result)[0]).toMatch(/`body`: This field is required\./);
    },
  );

  it.each(["add_internal_note", "reply_to_reviewer"])(
    "%s refuses a body over 10,000 characters as a tool error on the field",
    async (name) => {
      const result = await callTool(name, { body: "a".repeat(10_001) });

      expect(result.isError).toBe(true);
      expect(texts(result)[0]).toMatch(/`body`: /);
      expect(commentRows).toHaveLength(0);
    },
  );

  it.each(["add_internal_note", "reply_to_reviewer"])(
    "%s answers a Feedback outside the coverage with not_found",
    async (name) => {
      seedToken(["comments:write", "comments:reply"], [OTHER_PROJECT_ID]);

      const result = await callTool(name, { body: "Hello." });

      expect(result.isError).toBe(true);
      expect(texts(result)[0]).toMatch(/Code: not_found/);
      expect(commentRows).toHaveLength(0);
    },
  );
});

describe("The Comment tools with a Member as caller", () => {
  const SAM = { name: "Sam Lee", email: "sam@example.test" };

  async function callAsMember(
    name: string,
    args: Record<string, unknown>,
    projectIds?: string[],
  ) {
    const { client } = await connect({
      caller: memberCaller({
        scopes: ["comments:write", "comments:reply"],
        projectIds,
      }),
    });
    return client.callTool({
      name,
      arguments: { feedback_id: FEEDBACK_ID, ...args },
    });
  }

  beforeEach(() => {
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
  });

  it("writes an Internal note as the Member", async () => {
    const result = await callAsMember("add_internal_note", {
      body: "Fixed in `save.ts`.",
    });

    expect(result.isError).toBeFalsy();
    expect(commentRows).toHaveLength(1);
    expect(apiV2Prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          visibility: "internal",
          authorKind: "user",
          authorUserId: MEMBER_USER_ID,
          authorTokenId: null,
          authorName: SAM.name,
        }) as unknown,
      }),
    );
  });

  it("signs a Reply with the Member's name", async () => {
    const result = await callAsMember("reply_to_reviewer", {
      body: "Which browser?",
    });

    expect(result.isError).toBeFalsy();
    expect(apiV2Prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          visibility: "reviewer",
          authorKind: "user",
          authorUserId: MEMBER_USER_ID,
          authorName: SAM.name,
        }) as unknown,
      }),
    );
  });

  it("refuses a User who is no longer a Member, and stores nothing", async () => {
    apiV2Prisma.member.findFirst.mockResolvedValue(null);

    const result = await callAsMember("add_internal_note", { body: "Hi." });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toMatch(/Code: forbidden/);
    expect(commentRows).toHaveLength(0);
  });

  it("finds no Feedback outside the Projects of the connection", async () => {
    const result = await callAsMember("add_internal_note", { body: "Hi." }, [
      OTHER_PROJECT_ID,
    ]);

    expect(texts(result)[0]).toMatch(/Code: not_found/);
    expect(commentRows).toHaveLength(0);
  });
});
