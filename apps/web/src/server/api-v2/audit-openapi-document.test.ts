import { describe, expect, it } from "vitest";

import { auditOpenApiDocument } from "./audit-openapi-document";

function completeOperation() {
  return {
    operationId: "updateFeedback",
    summary: "Update a Feedback",
    description: "Changes the fields sent and returns the Feedback.",
    tags: ["Feedback"],
    security: [{ bearerAuth: ["feedbacks:write"] }],
    requestBody: {
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/FeedbackUpdate" },
          example: { status: "archived" },
        },
      },
    },
    responses: {
      "200": {
        description: "The Feedback.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/Feedback" },
            example: { id: "feedback_1" },
          },
        },
      },
      "404": {
        description: "Not found.",
        content: {
          "application/problem+json": {
            schema: { $ref: "#/components/schemas/Problem" },
          },
        },
      },
    },
  };
}

function documentWith(operation: Record<string, unknown>) {
  return {
    tags: [{ name: "Feedback" }],
    components: { securitySchemes: { bearerAuth: { type: "http" } } },
    paths: { "/api/v2/feedbacks/{id}": { patch: operation } },
  };
}

describe("auditOpenApiDocument", () => {
  it("passes a complete operation", () => {
    expect(auditOpenApiDocument(documentWith(completeOperation()))).toEqual([]);
  });

  it.each([
    "completeAttachment",
    "rotateWebhookSigningSecret",
    "expirePreviousWebhookSigningSecret",
    "testWebhookEndpoint",
    "redeliverWebhookDelivery",
  ])("accepts the operation verb of %s", (operationId) => {
    expect(
      auditOpenApiDocument(
        documentWith({ ...completeOperation(), operationId }),
      ),
    ).toEqual([]);
  });

  it.each([
    ["a missing operationId", { operationId: undefined }, "operationId"],
    [
      "an operationId off the fixed form",
      { operationId: "feedbackPatch" },
      "operationId",
    ],
    ["a missing summary", { summary: undefined }, "summary"],
    ["a summary over two lines", { summary: "Update\nThen more" }, "summary"],
    ["a summary ending with a period", { summary: "Update." }, "period"],
    ["a missing description", { description: "" }, "description"],
    ["no tag", { tags: [] }, "exactly one tag"],
    ["two tags", { tags: ["Feedback", "Video"] }, "exactly one tag"],
    ["an undeclared tag", { tags: ["Videos"] }, "not declared"],
    ["no scopes", { security: undefined }, "scopes"],
    ["an unknown scheme", { security: [{ apiKey: [] }] }, "scopes"],
  ])("reports %s", (_case, override, expected) => {
    const breaches = auditOpenApiDocument(
      documentWith({ ...completeOperation(), ...override }),
    );

    expect(breaches).toEqual([expect.stringContaining(expected)]);
    expect(breaches[0]).toMatch(/^PATCH \/api\/v2\/feedbacks\/\{id\}: /);
  });

  it("reports a request body without an example", () => {
    const operation = completeOperation();
    delete (
      operation.requestBody.content["application/json"] as {
        example?: unknown;
      }
    ).example;

    expect(auditOpenApiDocument(documentWith(operation))).toEqual([
      expect.stringContaining("request body has no example"),
    ]);
  });

  it("reports a success response without an example", () => {
    const operation = completeOperation();
    delete (
      operation.responses["200"].content["application/json"] as {
        example?: unknown;
      }
    ).example;

    expect(auditOpenApiDocument(documentWith(operation))).toEqual([
      expect.stringContaining("200 application/json response has no example"),
    ]);
  });

  it("reports an inlined resource schema", () => {
    const operation = completeOperation();
    operation.responses["200"].content["application/json"].schema = {
      type: "object",
    } as never;

    expect(auditOpenApiDocument(documentWith(operation))).toEqual([
      expect.stringContaining("200 application/json schema is inlined"),
    ]);
  });

  it("reports an operation without a success response", () => {
    const operation = completeOperation();
    delete (operation.responses as { "200"?: unknown })["200"];

    expect(auditOpenApiDocument(documentWith(operation))).toEqual([
      expect.stringContaining("no success response"),
    ]);
  });

  it("reports an operationId used twice", () => {
    const document = documentWith(completeOperation());
    document.paths["/api/v2/feedbacks" as keyof typeof document.paths] = {
      patch: completeOperation(),
    };

    expect(auditOpenApiDocument(document)).toEqual([
      expect.stringContaining("used twice"),
    ]);
  });
});
