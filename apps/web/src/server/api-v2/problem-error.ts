import type { ProblemExtensions, ProblemFieldError } from "./problem";

/**
 * A v2 refusal no `DomainError` expresses, thrown from a handler and answered
 * by the app's error handler as a problem body with this `code`.
 */
export class ProblemError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors?: ProblemFieldError[];
  readonly extensions?: ProblemExtensions;

  constructor({
    status,
    code,
    detail,
    errors,
    extensions,
  }: {
    status: number;
    code: string;
    detail: string;
    errors?: ProblemFieldError[];
    /** Members the body carries beside `code`, such as a Plan's figures. */
    extensions?: ProblemExtensions;
  }) {
    super(detail);
    this.name = "ProblemError";
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.extensions = extensions;
  }
}
