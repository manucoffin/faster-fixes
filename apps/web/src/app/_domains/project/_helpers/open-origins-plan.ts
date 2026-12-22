import { ForbiddenError } from "@/server/errors/domain-errors";

/** `plan_feature_unavailable`: an Open origin is added on a Plan without them. */
export class OpenOriginsFeatureUnavailableError extends ForbiddenError {
  readonly reason = "plan_feature_unavailable" as const;

  constructor() {
    super("Open origins are available on Pro and Agency.");
    this.name = "OpenOriginsFeatureUnavailableError";
  }
}

/**
 * `plan_limit_reached`: an Open origin is added to a list longer than the
 * Plan allows per Project. `current` is how many the Project holds.
 */
export class OpenOriginsCeilingReachedError extends ForbiddenError {
  readonly reason = "plan_limit_reached" as const;
  readonly resource = "open_origins" as const;

  constructor(
    readonly limit: number,
    readonly current: number,
  ) {
    super(
      `Your plan allows ${limit} open origins per project. Remove one before adding another.`,
    );
    this.name = "OpenOriginsCeilingReachedError";
  }
}

/** Whether `next` holds an entry `stored` does not, both normalised. */
export function addsOpenOrigin(
  stored: readonly string[],
  next: readonly string[],
): boolean {
  return next.some((entry) => !stored.includes(entry));
}

/**
 * Refuses a list that holds an entry not already stored and is longer than
 * `ceiling`, `null` for none. So anything can be removed, on Free too, an
 * entry can be swapped only within the ceiling, and a list kept from a larger
 * Plan stays as it is.
 */
export function checkOpenOriginsCeiling({
  stored,
  next,
  ceiling,
}: {
  stored: readonly string[];
  next: readonly string[];
  ceiling: number | null;
}): void {
  if (ceiling === null || !addsOpenOrigin(stored, next)) return;
  if (ceiling === 0) throw new OpenOriginsFeatureUnavailableError();
  if (next.length > ceiling) {
    throw new OpenOriginsCeilingReachedError(ceiling, stored.length);
  }
}
