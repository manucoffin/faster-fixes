import {
  EXTRA_ORIGINS_CEILING,
  type ExtraOriginRefusal,
  ExtraOriginsRefusedError,
} from "@/app/_domains/project";

import { ProblemError } from "../problem-error";

function refusalDetail({ entry, reason }: ExtraOriginRefusal): string {
  switch (reason) {
    case "invalid_host":
      return `\`${entry}\` is not a host. Send a hostname such as staging-agency.com, a pattern with one \`*\` such as mysite-*.vercel.app, or a URL.`;
    case "wildcard_too_broad":
      return `\`${entry}\` is too broad: the \`*\` cannot sit in the public suffix, and the label directly under the public suffix keeps a literal part, as in mysite-*.vercel.app.`;
    case "covered_by_domain":
      return `\`${entry}\` is already an Allowed origin: the \`domain\` and its subdomains cover it.`;
    case "too_big":
      return `\`${entry}\` is past the ceiling: a Project has at most ${EXTRA_ORIGINS_CEILING} Extra origins, counted once duplicates are dropped.`;
  }
}

/**
 * The one place the refusals of the Project services become a status and a
 * code (ADR-0012), shared by the Project operations: every refused Extra
 * origin is pointed at in `errors`. Anything else is rethrown for the app's
 * error handler.
 */
export function rethrowProjectRefusal(error: unknown): never {
  if (error instanceof ExtraOriginsRefusedError) {
    throw new ProblemError({
      status: 400,
      code: "validation_failed",
      detail: "The request is invalid. See `errors` for each faulty field.",
      errors: error.refusals.map((refusal) => ({
        pointer: `#/extra_origins/${refusal.index}`,
        code: refusal.reason,
        detail: refusalDetail(refusal),
      })),
    });
  }
  throw error;
}
