/**
 * Which Projects an API token covers. `none` is a chosen list every Project of
 * which was deleted: the token reaches nothing, and never falls back to every
 * Project.
 */
export type AgentTokenCoverage =
  | { kind: "all" }
  | { kind: "projects"; projects: { id: string; name: string }[] }
  | { kind: "none" };

export function getAgentTokenCoverage({
  coversAllProjects,
  projects,
}: {
  coversAllProjects: boolean;
  projects: { id: string; name: string }[];
}): AgentTokenCoverage {
  if (coversAllProjects) return { kind: "all" };
  if (projects.length === 0) return { kind: "none" };
  return { kind: "projects", projects };
}
