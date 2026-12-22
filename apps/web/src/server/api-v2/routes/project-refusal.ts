import {
  EXTRA_ORIGINS_CEILING,
  OpenOriginsCeilingReachedError,
  OpenOriginsFeatureUnavailableError,
  type OriginRefusal,
  OriginsRefusedError,
} from "@/app/_domains/project";

import { ProblemError } from "../problem-error";

const POINTER_FIELD = {
  extraOrigins: "extra_origins",
  openOrigins: "open_origins",
} as const;

function refusalDetail({ entry, reason }: OriginRefusal): string {
  switch (reason) {
    case "invalid_host":
      return `\`${entry}\` is not a host. Send a hostname such as staging-agency.com, a pattern with one \`*\` such as mysite-*.vercel.app, or a URL.`;
    case "wildcard_too_broad":
      return `\`${entry}\` is too broad: the \`*\` cannot sit in the public suffix, and the label directly under the public suffix keeps a literal part, as in mysite-*.vercel.app.`;
    case "covered_by_domain":
      return `\`${entry}\` is already an Allowed origin: the \`domain\` and its subdomains cover it.`;
    case "too_big":
      return `\`${entry}\` is past the ceiling: a Project has at most ${EXTRA_ORIGINS_CEILING} Extra origins, counted once duplicates are dropped.`;
    case "outside_allowed_origins":
      return `\`${entry}\` is not inside the Allowed origins: the \`domain\` or one of its subdomains must cover it, or one Extra origin must match every host it matches. Add it to \`extra_origins\` first.`;
  }
}

/**
 * The one place the refusals of the Project services become a status and a
 * code (ADR-0012), shared by the Project operations: every refused Extra
 * origin and Open origin is pointed at in `errors`, and the Plan's refusals
 * of Open origins come after them. Anything else is rethrown for the app's
 * error handler.
 */
export function rethrowProjectRefusal(error: unknown): never {
  if (error instanceof OriginsRefusedError) {
    throw new ProblemError({
      status: 400,
      code: "validation_failed",
      detail: "The request is invalid. See `errors` for each faulty field.",
      errors: error.refusals.map((refusal) => ({
        pointer: `#/${POINTER_FIELD[refusal.field]}/${refusal.index}`,
        code: refusal.reason,
        detail: refusalDetail(refusal),
      })),
    });
  }
  if (error instanceof OpenOriginsFeatureUnavailableError) {
    throw new ProblemError({
      status: 403,
      code: error.reason,
      detail:
        "The Organization's Plan does not include Open origins. Stored ones can still be removed.",
    });
  }
  if (error instanceof OpenOriginsCeilingReachedError) {
    const { limit, current, resource } = error;
    throw new ProblemError({
      status: 403,
      code: error.reason,
      detail: `The Plan allows ${limit} Open origins per Project and this one holds ${current}. A list that adds an entry must hold at most ${limit}. Remove one or upgrade the Plan.`,
      extensions: { resource, limit, current },
    });
  }
  throw error;
}
