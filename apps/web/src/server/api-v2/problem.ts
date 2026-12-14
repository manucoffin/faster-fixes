import { z } from "@hono/zod-openapi";

/**
 * The RFC 9457 problem body every v2 error answers with (ADR-0037). `code` is
 * the stable value a client tests; `title` is the status phrase, since `type`
 * stays `about:blank`.
 */
export const ProblemFieldErrorSchema = z
  .object({
    pointer: z.string().openapi({
      description:
        "Where the faulty value is: a JSON Pointer into the body (`#/items/0/title`), `?name` for a query parameter, `param:name` for a path parameter.",
      example: "#/title",
    }),
    code: z.string().openapi({
      description: "Stable, `snake_case` reason for this field.",
      example: "required",
    }),
    detail: z.string().openapi({
      description: "A sentence explaining the problem with this field.",
      example: "This field is required.",
    }),
  })
  .openapi("ProblemFieldError");

export const ProblemSchema = z
  .object({
    type: z.string().openapi({ example: "about:blank" }),
    title: z.string().openapi({ example: "Unauthorized" }),
    status: z.number().int().openapi({ example: 401 }),
    detail: z.string().openapi({
      example: "The API token is missing, unknown, revoked or expired.",
    }),
    code: z.string().openapi({
      description: "Stable, `snake_case` value to test in client code.",
      example: "unauthorized",
    }),
    request_id: z.string().openapi({
      description:
        "The `X-Request-Id` of the response. Quote it when contacting support.",
      example: "0f8fad5b-d9cb-469f-a165-70867728950e",
    }),
    errors: z.array(ProblemFieldErrorSchema).optional().openapi({
      description: "One entry per faulty field, on validation failures only.",
    }),
  })
  .openapi("Problem");

export type ProblemFieldError = z.infer<typeof ProblemFieldErrorSchema>;

const TITLE_BY_STATUS: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  409: "Conflict",
  412: "Precondition Failed",
  415: "Unsupported Media Type",
  422: "Unprocessable Content",
  429: "Too Many Requests",
  500: "Internal Server Error",
};

type ProblemInit = {
  status: number;
  code: string;
  detail: string;
  requestId: string;
  errors?: ProblemFieldError[];
  headers?: Record<string, string>;
};

/** Builds the `application/problem+json` response for one error. */
export function problemResponse({
  status,
  code,
  detail,
  requestId,
  errors,
  headers,
}: ProblemInit): Response {
  const body = {
    type: "about:blank",
    title: TITLE_BY_STATUS[status] ?? "Error",
    status,
    detail,
    code,
    request_id: requestId,
    ...(errors ? { errors } : {}),
  };

  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...headers,
      "Content-Type": "application/problem+json",
      "X-Request-Id": requestId,
    },
  });
}
