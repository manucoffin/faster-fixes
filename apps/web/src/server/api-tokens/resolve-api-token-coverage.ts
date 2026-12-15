type CoverageProject = { id: string; publicId: string };

type ResolveApiTokenCoverageInput = {
  coversAllProjects: boolean;
  /** The Projects of the token's chosen list, ignored when it covers all. */
  chosenProjectIds: string[];
  organizationProjects: CoverageProject[];
};

/**
 * The Projects a token reaches: every Project of its Organization, or the
 * ones of its chosen list. A chosen list never widens, so an empty one
 * reaches nothing.
 */
export function resolveApiTokenCoverage({
  coversAllProjects,
  chosenProjectIds,
  organizationProjects,
}: ResolveApiTokenCoverageInput): CoverageProject[] {
  if (coversAllProjects) return organizationProjects;
  const chosen = new Set(chosenProjectIds);
  return organizationProjects.filter(({ id }) => chosen.has(id));
}
