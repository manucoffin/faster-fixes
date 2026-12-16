/**
 * The completeness rules every v2 operation meets, so the generated reference
 * is never missing a piece (ADR-0037). Returns one sentence per breach, empty
 * when the document is complete.
 */

const HTTP_METHODS = [
  "get",
  "put",
  "post",
  "delete",
  "patch",
  "head",
  "options",
];

// `rotate` and `expire` act on a Signing secret, which is neither created nor
// deleted by them; `test` and `redeliver` send a request to a Webhook endpoint.
const OPERATION_ID_FORM =
  /^(list|get|create|update|delete|complete|rotate|expire|test|redeliver)[A-Z][A-Za-z]*$/;

type MediaType = { schema?: unknown; example?: unknown; examples?: unknown };

type Operation = {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  security?: Record<string, string[]>[];
  requestBody?: { content?: Record<string, MediaType> };
  responses?: Record<string, { content?: Record<string, MediaType> }>;
};

type AuditedDocument = {
  tags?: { name: string }[];
  components?: { securitySchemes?: Record<string, unknown> };
  paths?: Record<string, Record<string, unknown>>;
};

function isNamedSchema(schema: unknown) {
  return (
    typeof schema === "object" &&
    schema !== null &&
    "$ref" in schema &&
    typeof schema.$ref === "string" &&
    schema.$ref.startsWith("#/components/schemas/")
  );
}

function hasExample(media: MediaType) {
  return media.example !== undefined || media.examples !== undefined;
}

function auditMetadata(operation: Operation, document: AuditedDocument) {
  const declaredTags = new Set(document.tags?.map((tag) => tag.name));
  const schemes = Object.keys(document.components?.securitySchemes ?? {});
  const [tag] = operation.tags ?? [];
  const scopesDeclared =
    !!operation.security?.length &&
    operation.security.every((requirement) => {
      const keys = Object.keys(requirement);
      return keys.length === 1 && schemes.includes(keys[0] ?? "");
    });

  return [
    !OPERATION_ID_FORM.test(operation.operationId ?? "") &&
      "the operationId is missing or not of the form listX, getX, createX, updateX, deleteX, completeX, rotateX, expireX, testX or redeliverX.",
    (!operation.summary || operation.summary.includes("\n")) &&
      "the summary is missing or longer than one line.",
    // The summary is the title of the operation's reference page.
    operation.summary?.endsWith(".") &&
      "the summary ends with a period: it is a title, not a sentence.",
    !operation.description && "the description is missing.",
    operation.tags?.length !== 1 && "the operation needs exactly one tag.",
    operation.tags?.length === 1 &&
      !declaredTags.has(tag ?? "") &&
      `the tag ${tag} is not declared in the document's tags.`,
    !scopesDeclared &&
      "the required scopes are not declared on the bearer scheme.",
  ].filter((breach): breach is string => typeof breach === "string");
}

function auditBodies(operation: Operation) {
  const breaches: string[] = [];

  for (const [type, media] of Object.entries(
    operation.requestBody?.content ?? {},
  )) {
    if (!hasExample(media)) {
      breaches.push(`the ${type} request body has no example.`);
    }
    if (!isNamedSchema(media.schema)) {
      breaches.push(`the ${type} request body schema is inlined.`);
    }
  }

  const responses = Object.entries(operation.responses ?? {});
  if (!responses.some(([status]) => status.startsWith("2"))) {
    breaches.push("no success response is declared.");
  }
  const mediaTypes = responses.flatMap(([status, response]) =>
    Object.entries(response.content ?? {}).map(
      ([type, media]) => [status, type, media] as const,
    ),
  );
  for (const [status, type, media] of mediaTypes) {
    if (!isNamedSchema(media.schema)) {
      breaches.push(`the ${status} ${type} schema is inlined.`);
    }
    if (status.startsWith("2") && !hasExample(media)) {
      breaches.push(`the ${status} ${type} response has no example.`);
    }
  }

  return breaches;
}

export function auditOpenApiDocument(document: AuditedDocument): string[] {
  const breaches: string[] = [];
  const operationIds = new Set<string>();

  const operations = Object.entries(document.paths ?? {}).flatMap(
    ([path, item]) =>
      HTTP_METHODS.filter((method) => item[method]).map((method) => ({
        name: `${method.toUpperCase()} ${path}`,
        operation: item[method] as Operation,
      })),
  );

  for (const { name, operation } of operations) {
    const own = [
      ...auditMetadata(operation, document),
      ...auditBodies(operation),
    ];
    const { operationId } = operation;
    if (operationId && operationIds.has(operationId)) {
      own.push(`the operationId ${operationId} is used twice.`);
    }
    if (operationId) operationIds.add(operationId);
    breaches.push(...own.map((breach) => `${name}: ${breach}`));
  }

  return breaches;
}
