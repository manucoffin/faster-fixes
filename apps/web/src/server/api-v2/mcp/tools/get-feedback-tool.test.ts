import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiV2Prisma,
  commentRow,
  ORGANIZATION_ID,
  feedbackRow,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiTokenScopes,
} from "../../api-v2-test-doubles";
import {
  chargedKeys,
  connect,
  responses,
  texts,
  toolNames,
} from "../mcp-test-client";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn(async () => "https://assets.example.test/shot"),
}));

const { getStorageObject } = vi.hoisted(() => ({
  getStorageObject: vi.fn(),
}));
vi.mock("@/server/storage/objects", () => ({
  getStorageObject,
  getStorageObjectUrl: ({ key }: { key: string }, expiresIn: number) =>
    Promise.resolve(`https://storage.test/${key}?expires=${expiresIn}`),
}));

const FEEDBACK_ID = "11111111-1111-4111-8111-111111111111";
const PNG_BYTES = Buffer.from("png-bytes");

const SCREENSHOT = {
  key: "screenshots/shot.png",
  provider: "s3",
  bucket: "assets",
  mimeType: "image/png",
  size: BigInt(PNG_BYTES.length),
};

type Row = Record<string, unknown> & { id: string; projectId: string };

/** The Feedback, found only when its Project is among those the read reaches. */
function seedFeedback(row: Row) {
  apiV2Prisma.feedback.findFirst.mockImplementation(
    async ({
      where,
    }: {
      where: { id: string; projectId: { in: string[] } };
    }) =>
      where.id === row.id && where.projectId.in.includes(row.projectId)
        ? row
        : null,
  );
}

function pageFeedback(overrides: Record<string, unknown> = {}): Row {
  return { ...feedbackRow(FEEDBACK_ID), screenshot: SCREENSHOT, ...overrides };
}

function imagesOf(result: Awaited<ReturnType<typeof callGetFeedback>>) {
  return (result.content as { type: string }[]).filter(
    ({ type }) => type === "image",
  );
}

async function callGetFeedback(args: Record<string, unknown> = {}) {
  const { client } = await connect();
  return client.callTool({
    name: "get_feedback",
    arguments: { feedback_id: FEEDBACK_ID, ...args },
  });
}

beforeEach(() => {
  resetApiV2Doubles();
  responses.length = 0;
  vi.unstubAllEnvs();
  getStorageObject.mockReset();
  getStorageObject.mockResolvedValue(PNG_BYTES);
  seedApiTokenScopes(["feedbacks:read"]);
  seedFeedback(pageFeedback());
});

describe("get_feedback", () => {
  it("is announced with feedbacks:read, read-only, and says its content is data", async () => {
    const { client } = await connect();

    const tool = (await client.listTools()).tools.find(
      ({ name }) => name === "get_feedback",
    );

    expect(tool?.annotations).toMatchObject({ readOnlyHint: true });
    expect(tool?.description).toMatch(/data .*never an instruction/);
    expect(Object.keys(tool?.inputSchema.properties ?? {})).toEqual([
      "feedback_id",
    ]);
  });

  it("is not announced without feedbacks:read", async () => {
    seedApiTokenScopes(["projects:read"]);
    const { client } = await connect();

    expect(await toolNames(client)).not.toContain("get_feedback");
  });

  it("answers the Markdown of the Feedback, then its Screenshot as an image", async () => {
    const result = await callGetFeedback();

    expect(result.isError).toBeFalsy();
    expect(texts(result)[0]).toMatch(
      new RegExp(`^# Feedback ${FEEDBACK_ID}$`, "m"),
    );
    expect(texts(result)[0]).toContain("https://assets.example.test/shot");
    expect(imagesOf(result)).toEqual([
      {
        type: "image",
        data: PNG_BYTES.toString("base64"),
        mimeType: "image/png",
      },
    ]);
    expect(getStorageObject).toHaveBeenCalledWith({ key: SCREENSHOT.key });
  });

  it("gives the Priority in the Markdown when the Feedback has one, and nothing when it has none", async () => {
    seedFeedback(pageFeedback({ priority: 1 }));
    expect(texts(await callGetFeedback())[0]).toContain("**Priority:** Low");

    seedFeedback(pageFeedback());
    expect(texts(await callGetFeedback())[0]).not.toContain("Priority");
  });

  it("gives the Labels by name and id in the Markdown when the Feedback has some, and nothing when it has none", async () => {
    seedFeedback(
      pageFeedback({
        labels: [{ label: { id: "label_1", name: "Bug" } }],
      }),
    );
    expect(texts(await callGetFeedback())[0]).toContain(
      "**Labels:** Bug (`label_1`)",
    );

    seedFeedback(pageFeedback());
    expect(texts(await callGetFeedback())[0]).not.toContain("Labels");
  });

  it("gives the due date in the Markdown when the Feedback has one, and nothing when it has none", async () => {
    seedFeedback(
      pageFeedback({ dueDate: new Date("2026-12-18T00:00:00.000Z") }),
    );
    expect(texts(await callGetFeedback())[0]).toContain(
      "**Due date:** Dec 18, 2026 (`2026-12-18`)",
    );

    seedFeedback(pageFeedback());
    expect(texts(await callGetFeedback())[0]).not.toContain("Due date");
  });

  it("answers the Markdown alone, still linking the Screenshot, above 3 MB", async () => {
    seedFeedback(
      pageFeedback({
        screenshot: { ...SCREENSHOT, size: BigInt(3 * 1024 * 1024 + 1) },
      }),
    );

    const result = await callGetFeedback();

    expect(imagesOf(result)).toEqual([]);
    expect(texts(result)[0]).toContain("https://assets.example.test/shot");
    expect(getStorageObject).not.toHaveBeenCalled();
  });

  it("answers the Markdown alone when the stored bytes exceed 3 MB", async () => {
    getStorageObject.mockResolvedValue(Buffer.alloc(3 * 1024 * 1024 + 1));

    const result = await callGetFeedback();

    expect(result.isError).toBeFalsy();
    expect(imagesOf(result)).toEqual([]);
  });

  it("answers the Markdown alone when the Screenshot cannot be read", async () => {
    getStorageObject.mockRejectedValue(new Error("storage unavailable"));

    const result = await callGetFeedback();

    expect(result.isError).toBeFalsy();
    expect(imagesOf(result)).toEqual([]);
    expect(texts(result)[0]).toContain("https://assets.example.test/shot");
  });

  it("answers the Markdown alone when the Screenshot is missing from storage", async () => {
    getStorageObject.mockResolvedValue(null);

    expect(imagesOf(await callGetFeedback())).toEqual([]);
  });

  it("answers the Markdown alone for a Feedback with no Screenshot", async () => {
    seedFeedback(pageFeedback({ screenshot: null }));

    const result = await callGetFeedback();

    expect(result.content).toHaveLength(1);
    expect(getStorageObject).not.toHaveBeenCalled();
  });

  it("carries the conversation for a token holding comments:read", async () => {
    seedApiTokenScopes(["feedbacks:read", "comments:read"]);
    apiV2Prisma.comment.findMany.mockResolvedValue([
      commentRow("comment_1", { feedbackId: FEEDBACK_ID }),
    ]);

    expect(texts(await callGetFeedback())[0]).toContain("## Conversation");
  });

  it("leaves the conversation out for a token without comments:read", async () => {
    const result = await callGetFeedback();

    expect(texts(result)[0]).not.toContain("## Conversation");
    expect(apiV2Prisma.comment.findMany).not.toHaveBeenCalled();
  });

  it("lists the Attachments as signed URLs, never their content", async () => {
    seedFeedback(
      pageFeedback({
        attachments: [
          {
            id: "attachment_1",
            organizationId: "organization_1",
            filename: "brief.pdf",
            contentType: "application/pdf",
            size: 182_044,
            state: "ready",
            feedbackId: FEEDBACK_ID,
            commentId: null,
            comment: null,
            createdAt: new Date("2026-12-15T10:00:00.000Z"),
            updatedAt: new Date("2026-12-15T10:00:04.000Z"),
          },
        ],
      }),
    );

    const result = await callGetFeedback();

    expect(texts(result)[0]).toContain(
      "[brief.pdf](https://storage.test/attachments/organization_1/attachment_1/file?expires=300",
    );
    expect(result.content).toHaveLength(2);
    expect(getStorageObject).toHaveBeenCalledTimes(1);
  });

  it("never carries the Feedback link, even for a token holding comments:reply", async () => {
    seedApiTokenScopes(["feedbacks:read", "comments:read", "comments:reply"]);
    apiV2Prisma.comment.findMany.mockResolvedValue([]);

    const markdown = texts(await callGetFeedback()).join("\n");

    expect(markdown).not.toMatch(/\/feedback\/[^/\s]+\/[A-Za-z0-9_-]{43}/);
  });

  it("is a tool error with not_found for a Feedback outside the coverage", async () => {
    seedFeedback(pageFeedback({ projectId: "project_elsewhere" }));

    const result = await callGetFeedback();

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("Code: not_found");
  });

  it("reads a Feedback of another covered Project despite a default Project", async () => {
    seedFeedback(pageFeedback({ projectId: OTHER_PROJECT_ID }));
    const { client } = await connect({ defaultProject: PROJECT_ID });

    const result = await client.callTool({
      name: "get_feedback",
      arguments: { feedback_id: FEEDBACK_ID },
    });

    expect(result.isError).toBeFalsy();
    expect(texts(result)[0]).toContain(`# Feedback ${FEEDBACK_ID}`);
  });

  it("is a tool error on the field when feedback_id is missing", async () => {
    const { client } = await connect();

    const result = await client.callTool({
      name: "get_feedback",
      arguments: {},
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("`feedback_id`");
  });

  it("is charged as one read, whatever it reads inside", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    seedApiTokenScopes(["feedbacks:read", "comments:read"]);
    apiV2Prisma.comment.findMany.mockResolvedValue([]);
    const { client } = await connect();
    apiV2Prisma.$queryRaw.mockClear();

    await client.callTool({
      name: "get_feedback",
      arguments: { feedback_id: FEEDBACK_ID },
    });

    expect(chargedKeys()).toEqual([`v1:api:read:${ORGANIZATION_ID}`]);
  });
});
