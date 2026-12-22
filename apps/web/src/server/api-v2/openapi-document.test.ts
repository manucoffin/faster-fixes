import { Validator } from "@seriousme/openapi-schema-validator";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiV2Request, resetApiV2Doubles } from "./api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("./api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("./app");
const { auditOpenApiDocument } = await import("./audit-openapi-document");
const { OPENAPI_COPY_PATH } = await import("./openapi-document");

beforeEach(() => {
  resetApiV2Doubles();
});

type ServedDocument = {
  tags: { name: string }[];
  components: {
    securitySchemes: Record<string, unknown>;
    schemas: Record<string, unknown>;
  };
  paths: Record<string, Record<string, unknown>>;
};

async function servedDocument() {
  const response = await apiV2App.fetch(
    apiV2Request("/openapi.json", { token: null }),
  );
  return { response, document: (await response.json()) as ServedDocument };
}

describe("GET /api/v2/openapi.json", () => {
  it("answers without a token", async () => {
    const { response } = await servedDocument();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/);
    expect(response.headers.get("X-Request-Id")).toBeTruthy();
  });

  it("is a valid OpenAPI 3.1 document", async () => {
    const { document } = await servedDocument();
    const validator = new Validator();

    const result = await validator.validate(document);

    expect(result.errors ?? []).toEqual([]);
    expect(result.valid).toBe(true);
    expect(validator.version).toBe("3.1");
  });

  it("declares bearer authentication once", async () => {
    const { document } = await servedDocument();

    expect(document.components.securitySchemes).toEqual({
      bearerAuth: expect.objectContaining({ type: "http", scheme: "bearer" }),
    });
  });

  it("names the Token and Problem schemas", async () => {
    const { document } = await servedDocument();

    expect(Object.keys(document.components.schemas)).toEqual(
      expect.arrayContaining(["Token", "Problem"]),
    );
  });

  it("lists getToken as callable by any token", async () => {
    const { document } = await servedDocument();

    expect(document.paths["/api/v2/token"]?.get).toMatchObject({
      operationId: "getToken",
      security: [{ bearerAuth: [] }],
    });
  });

  it("lists the two scopes deleteReviewer needs together in one requirement", async () => {
    const { document } = await servedDocument();

    expect(document.paths["/api/v2/reviewers/{id}"]?.delete).toMatchObject({
      operationId: "deleteReviewer",
      security: [{ bearerAuth: ["reviewers:write", "feedbacks:write"] }],
    });
  });

  it("documents an operation's own 429 beside the request budget's", async () => {
    const { document } = await servedDocument();
    const responses = (operation: unknown) =>
      (operation as { responses: Record<string, { description: string }> })
        .responses;

    const invite = responses(
      document.paths["/api/v2/reviewers/{id}/invite"]?.post,
    )["429"]!.description;
    const link = responses(document.paths["/api/v2/reviewers/{id}/link"]?.post)[
      "429"
    ]!.description;

    expect(invite).toContain("`invite_recently_sent`");
    expect(invite).toContain("`invite_email_ceiling_reached`");
    expect(invite).toContain("request budget");
    expect(link).not.toContain("invite_recently_sent");
    expect(link).toContain("request budget");
  });

  it("leaves no operation incomplete", async () => {
    const { document } = await servedDocument();

    expect(auditOpenApiDocument(document)).toEqual([]);
  });
});

describe("The versioned copy", () => {
  it("matches the document the routes generate; run `pnpm --filter web openapi:generate` to update it", async () => {
    const { document } = await servedDocument();

    await expect(`${JSON.stringify(document, null, 2)}\n`).toMatchFileSnapshot(
      `../../../${OPENAPI_COPY_PATH}`,
    );
  });
});
