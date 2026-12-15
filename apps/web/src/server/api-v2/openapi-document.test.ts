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
