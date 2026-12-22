import { FullCoverageScopeSchema } from "../_services/create-agent-token.schema";

/** Whether a scope needs a token covering every Project. */
export function isFullCoverageScope(scope: string) {
  return FullCoverageScopeSchema.safeParse(scope).success;
}
