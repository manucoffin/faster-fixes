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

/** The `403` an operation answers when the Plan has no room left for it. */
export const PlanLimitProblemSchema = ProblemSchema.extend({
  resource: z.string().optional().openapi({
    description:
      "On `plan_limit_reached`: the ceiling reached, such as `feedbacks`.",
    example: "feedbacks",
  }),
  limit: z.number().int().optional().openapi({
    description: "On `plan_limit_reached`: the Plan's ceiling.",
    example: 5000,
  }),
  current: z.number().int().optional().openapi({
    description: "On `plan_limit_reached`: how much of it is used.",
    example: 4990,
  }),
}).openapi("PlanLimitProblem");

/** The `429` past the Organization's request budget. */
export const RateLimitProblemSchema = ProblemSchema.extend({
  retry_after: z.number().int().openapi({
    description:
      "Seconds to wait before retrying, the value of the `Retry-After` header.",
    example: 1800,
  }),
}).openapi("RateLimitProblem");

/** The `409` of an address another Reviewer of the Project holds. */
export const ReviewerEmailTakenProblemSchema = ProblemSchema.extend({
  reviewer: z
    .object({
      id: z
        .string()
        .openapi({ example: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e" }),
      name: z.string().openapi({ example: "Dana Whitfield" }),
      active: z.boolean().openapi({
        description: "`false`: restore this Reviewer rather than create one.",
        example: true,
      }),
    })
    .optional()
    .openapi({
      description:
        "On `reviewer_email_taken`: the Reviewer who holds the address.",
    }),
}).openapi("ReviewerEmailTakenProblem");

/** The `403` past a limit that holds on every Plan, such as 100 Labels. */
export const LimitProblemSchema = ProblemSchema.extend({
  resource: z.string().optional().openapi({
    description: "On `limit_reached`: the limit reached, such as `labels`.",
    example: "labels",
  }),
  limit: z.number().int().optional().openapi({
    description: "On `limit_reached`: the limit.",
    example: 100,
  }),
  current: z.number().int().optional().openapi({
    description: "On `limit_reached`: how much of it is used.",
    example: 100,
  }),
}).openapi("LimitProblem");

/** The `409` of a name another Label of the Organization holds. */
export const LabelNameTakenProblemSchema = ProblemSchema.extend({
  label: z
    .object({
      id: z
        .string()
        .openapi({ example: "5b7d9f1a-3c5e-4a7b-9d1f-3e5a7c9b1d2f" }),
      name: z.string().openapi({ example: "Bug" }),
    })
    .optional()
    .openapi({
      description: "On `label_name_taken`: the Label that holds the name.",
    }),
}).openapi("LabelNameTakenProblem");

export type ProblemFieldError = z.infer<typeof ProblemFieldErrorSchema>;

type ProblemScalar = string | number | boolean | null;

/**
 * RFC 9457 extension members a refusal adds beside `code` and `errors`: a
 * scalar, or an object of scalars such as the Reviewer a `409` names.
 */
export type ProblemExtensions = Record<
  string,
  ProblemScalar | Record<string, ProblemScalar>
>;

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
  503: "Service Unavailable",
};

export type ProblemInit = {
  status: number;
  code: string;
  detail: string;
  requestId: string;
  errors?: ProblemFieldError[];
  extensions?: ProblemExtensions;
  headers?: Record<string, string>;
};

/** Builds the `application/problem+json` response for one error. */
export function problemResponse({
  status,
  code,
  detail,
  requestId,
  errors,
  extensions,
  headers,
}: ProblemInit): Response {
  const body = {
    ...extensions,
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
