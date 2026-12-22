import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiV2Prisma,
  apiV2Request,
  attachmentRows,
  ORGANIZATION_ID,
  resetApiV2Doubles,
  seedApiTokenScopes,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

// The storage double: signs nothing, and says which file the URL takes.
vi.mock("@/server/storage/objects", () => ({
  getStorageObjectUploadUrl: (
    { key }: { key: string },
    upload: { contentType: string; size: number },
    expiresIn: number,
  ) =>
    Promise.resolve(
      `https://bucket.test/${key}?type=${upload.contentType}&size=${upload.size}&expires=${expiresIn}`,
    ),
}));

const { apiV2App } = await import("../app");

const BRIEF = {
  filename: "brief.pdf",
  content_type: "application/pdf",
  size: 182044,
};

function post(body: unknown, headers?: Record<string, string>) {
  return apiV2App.request(
    apiV2Request("/attachments", { method: "POST", body, headers }),
  );
}

// The limiter's counters among the raw queries, the storage lock excepted.
function chargedKeys() {
  return apiV2Prisma.$queryRaw.mock.calls.flatMap((call: unknown[]) =>
    call
      .slice(1)
      .filter((value) => typeof value === "string" && value.startsWith("v1:")),
  );
}

beforeEach(() => {
  resetApiV2Doubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.stubEnv("STORAGE_PROVIDER", "local");
  seedApiTokenScopes(["comments:write"]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/v2/attachments", () => {
  it("reserves an uploading Attachment for the token and answers its upload URL, valid 15 minutes", async () => {
    const before = Date.now();

    const response = await post(BRIEF);

    expect(response.status).toBe(201);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toEqual({
      id: "attachment_1",
      filename: "brief.pdf",
      content_type: "application/pdf",
      size: 182044,
      status: "uploading",
      feedback_id: null,
      comment_id: null,
      url: null,
      url_expires_at: null,
      created_at: expect.any(String) as unknown,
      updated_at: expect.any(String) as unknown,
      upload_url: `https://bucket.test/attachments/${ORGANIZATION_ID}/attachment_1/file?type=application/pdf&size=182044&expires=900`,
      upload_url_expires_at: expect.any(String) as unknown,
    });
    const expiresAt = Date.parse(body.upload_url_expires_at as string);
    expect(expiresAt - before).toBeGreaterThanOrEqual(15 * 60 * 1000 - 1000);
    expect(expiresAt - before).toBeLessThanOrEqual(15 * 60 * 1000 + 1000);
    expect(response.headers.get("Location")).toBe(
      "/api/v2/attachments/attachment_1",
    );
    expect(attachmentRows).toEqual([
      expect.objectContaining({
        organizationId: ORGANIZATION_ID,
        state: "uploading",
        uploaderKind: "api",
        uploaderTokenId: API_TOKEN_ID,
      }),
    ]);
  });

  it("charges one write", async () => {
    await post(BRIEF);

    expect(chargedKeys()).toEqual([`v1:api:write:${ORGANIZATION_ID}`]);
  });

  it.each([
    [
      "a type outside the closed list",
      { ...BRIEF, filename: "logo.svg", content_type: "image/svg+xml" },
      "#/content_type",
    ],
    [
      "an extension the type does not accept",
      { ...BRIEF, filename: "brief.exe" },
      "#/filename",
    ],
    [
      "a file name above 255 characters",
      { ...BRIEF, filename: `${"a".repeat(252)}.pdf` },
      "#/filename",
    ],
    ["a size of zero", { ...BRIEF, size: 0 }, "#/size"],
    ["a size above 25,000,000 bytes", { ...BRIEF, size: 25_000_001 }, "#/size"],
  ])("refuses %s with a 400 on the field", async (_case, body, pointer) => {
    const response = await post(body);

    expect(response.status).toBe(400);
    const problem = (await response.json()) as {
      code: string;
      errors: { pointer: string }[];
    };
    expect(problem.code).toBe("validation_failed");
    expect(problem.errors.map((error) => error.pointer)).toEqual([pointer]);
    expect(attachmentRows).toHaveLength(0);
  });

  it("names the extension rule with its own code", async () => {
    const response = await post({ ...BRIEF, filename: "brief.exe" });

    const problem = (await response.json()) as {
      errors: { code: string; detail: string }[];
    };
    expect(problem.errors).toEqual([
      {
        pointer: "#/filename",
        code: "extension_mismatch",
        detail: "A file of type application/pdf must end in .pdf.",
      },
    ]);
  });

  it.each([["feedbacks:write"], ["comments:write"]])(
    "lets a token holding %s upload",
    async (scope) => {
      seedApiTokenScopes([scope]);

      const response = await post(BRIEF);

      expect(response.status).toBe(201);
    },
  );

  it.each([
    ["only the legacy `feedbacks:create`", ["feedbacks:create"]],
    [
      "read scopes and `comments:reply`",
      ["feedbacks:read", "comments:read", "comments:reply"],
    ],
  ])(
    "refuses a token holding %s with 403 insufficient_scope",
    async (_case, scopes) => {
      seedApiTokenScopes(scopes);

      const response = await post(BRIEF);

      expect(response.status).toBe(403);
      expect(((await response.json()) as { code: string }).code).toBe(
        "insufficient_scope",
      );
      expect(attachmentRows).toHaveLength(0);
    },
  );

  it("replays the first response for a repeated `Idempotency-Key` and reserves nothing more", async () => {
    const headers = { "Idempotency-Key": "upload-1" };

    const first = await post(BRIEF, headers);
    const second = await post(BRIEF, headers);

    expect(second.status).toBe(201);
    expect(second.headers.get("Idempotent-Replayed")).toBe("true");
    expect(await second.json()).toEqual(await first.json());
    expect(attachmentRows).toHaveLength(1);
  });

  describe("Attachment storage", () => {
    // The Free Plan allows 100,000,000 bytes.
    function storeAttachment(size: number, state: "ready" | "uploading") {
      attachmentRows.push({
        id: `stored_${attachmentRows.length + 1}`,
        organizationId: ORGANIZATION_ID,
        size,
        state,
      });
    }

    it("refuses an upload that would pass the limit with plan_limit_reached, and reserves nothing", async () => {
      storeAttachment(99_900_000, "ready");

      const response = await post(BRIEF);

      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({
        code: "plan_limit_reached",
        resource: "attachment_storage",
        limit: 100_000_000,
        current: 99_900_000,
      });
      expect(attachmentRows).toHaveLength(1);
    });

    it("lets an upload take the limit exactly", async () => {
      storeAttachment(100_000_000 - BRIEF.size, "ready");

      const response = await post(BRIEF);

      expect(response.status).toBe(201);
    });

    it("counts the uploads in progress, so two cannot pass the limit together", async () => {
      const half = { ...BRIEF, size: 20_000_000 };
      storeAttachment(70_000_000, "ready");

      const first = await post(half);
      const second = await post(half);

      expect(first.status).toBe(201);
      expect(second.status).toBe(403);
      expect(await second.json()).toMatchObject({
        limit: 100_000_000,
        current: 90_000_000,
      });
    });

    it("refuses an Organization above its limit after a downgrade and touches nothing stored", async () => {
      storeAttachment(4_000_000_000, "ready");

      const response = await post(BRIEF);

      expect(response.status).toBe(403);
      expect(attachmentRows).toEqual([
        expect.objectContaining({ id: "stored_1", state: "ready" }),
      ]);
    });

    it("refuses nothing on a self-hosted instance", async () => {
      vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
      storeAttachment(4_000_000_000, "ready");

      const response = await post(BRIEF);

      expect(response.status).toBe(201);
    });
  });
});
