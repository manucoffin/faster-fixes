import { BadRequestError } from "@/server/errors/domain-errors";

/** Why one entry of a Project's Extra origins is refused. */
export type ExtraOriginRefusalReason =
  | "invalid_host"
  | "wildcard_too_broad"
  | "covered_by_domain"
  | "too_big";

/** One refused entry, at its place in the list it was read from. */
export type ExtraOriginRefusal = {
  index: number;
  entry: string;
  reason: ExtraOriginRefusalReason;
};

/**
 * The Extra origins of a Project are refused, every faulty entry at once, so a
 * caller fixes them in one pass. Nothing was written.
 */
export class ExtraOriginsRefusedError extends BadRequestError {
  readonly refusals: ExtraOriginRefusal[];

  constructor(refusals: ExtraOriginRefusal[]) {
    super(
      refusals.length === 1
        ? "One of the Extra origins is refused."
        : `${refusals.length} of the Extra origins are refused.`,
    );
    this.name = "ExtraOriginsRefusedError";
    this.refusals = refusals;
  }
}
