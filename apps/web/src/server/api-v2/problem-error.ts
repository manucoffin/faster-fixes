import type { ProblemFieldError } from "./problem";

/**
 * A v2 refusal no `DomainError` expresses, thrown from a handler and answered
 * by the app's error handler as a problem body with this `code`.
 */
export class ProblemError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors?: ProblemFieldError[];

  constructor({
    status,
    code,
    detail,
    errors,
  }: {
    status: number;
    code: string;
    detail: string;
    errors?: ProblemFieldError[];
  }) {
    super(detail);
    this.name = "ProblemError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}
