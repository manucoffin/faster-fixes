import type { z } from "@hono/zod-openapi";

import { type ProblemFieldError, problemResponse } from "./problem";

export type ValidationTarget =
  | "json"
  | "query"
  | "param"
  | "header"
  | "cookie"
  | "form";

function pointerOf(target: ValidationTarget, path: PropertyKey[]): string {
  const segments = path.map((segment) =>
    String(segment).replaceAll("~", "~0").replaceAll("/", "~1"),
  );
  if (target === "query") return `?${segments.join(".")}`;
  if (target === "json" || target === "form") return `#/${segments.join("/")}`;
  return `${target}:${segments.join(".")}`;
}

function valueAt(input: unknown, path: PropertyKey[]): unknown {
  let value = input;
  for (const segment of path) {
    if (typeof value !== "object" || value === null) return undefined;
    value = (value as Record<PropertyKey, unknown>)[segment];
  }
  return value;
}

function fieldErrorsOf(
  target: ValidationTarget,
  error: z.ZodError,
  input: unknown,
): ProblemFieldError[] {
  return error.issues.flatMap((issue) => {
    // One entry per unknown key, so each is pointed at on its own.
    if (issue.code === "unrecognized_keys") {
      return issue.keys.map((key) => ({
        pointer: pointerOf(target, [...issue.path, key]),
        code: "unknown_field",
        detail: `\`${key}\` is not a known field.`,
      }));
    }

    const isMissing =
      issue.code === "invalid_type" && valueAt(input, issue.path) === undefined;
    // A refinement names its own stable code in `params.code`.
    const refinementCode =
      issue.code === "custom" && typeof issue.params?.code === "string"
        ? issue.params.code
        : undefined;
    return [
      {
        pointer: pointerOf(target, issue.path),
        code: isMissing ? "required" : (refinementCode ?? issue.code),
        detail: isMissing ? "This field is required." : issue.message,
      },
    ];
  });
}

/**
 * The `400` a request answers when a declared schema rejects it, one entry of
 * `errors` per faulty field.
 */
export function validationProblem(
  target: ValidationTarget,
  error: z.ZodError,
  input: unknown,
  requestId: string,
): Response {
  return problemResponse({
    status: 400,
    code: "validation_failed",
    detail: "The request is invalid. See `errors` for each faulty field.",
    errors: fieldErrorsOf(target, error, input),
    requestId,
  });
}
