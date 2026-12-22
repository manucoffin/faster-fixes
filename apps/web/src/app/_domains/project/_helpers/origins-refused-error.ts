import { BadRequestError } from "@/server/errors/domain-errors";

/** Why one entry of a Project's Extra origins is refused. */
export type ExtraOriginRefusalReason =
  | "invalid_host"
  | "wildcard_too_broad"
  | "covered_by_domain"
  | "too_big";

/** Why one entry of a Project's Open origins is refused. */
export type OpenOriginRefusalReason =
  | "invalid_host"
  | "outside_allowed_origins";

/** One refused entry, at its place in the list it was read from. */
export type OriginRefusal = { index: number; entry: string } & (
  | { field: "extraOrigins"; reason: ExtraOriginRefusalReason }
  | { field: "openOrigins"; reason: OpenOriginRefusalReason }
);

/**
 * The Extra origins or Open origins of a Project are refused, every faulty
 * entry of both lists at once, so a caller fixes them in one pass. Nothing was
 * written.
 */
export class OriginsRefusedError extends BadRequestError {
  readonly refusals: OriginRefusal[];

  constructor(refusals: OriginRefusal[]) {
    super(
      refusals.length === 1
        ? "One of the origins is refused."
        : `${refusals.length} of the origins are refused.`,
    );
    this.name = "OriginsRefusedError";
    this.refusals = refusals;
  }
}
