/**
 * Resolves a project identifier (public ID or internal ID) to its internal ID,
 * among the Projects the API token's coverage reaches.
 */
export function resolveProjectId(
  publicIdOrId: string,
  orgProjects: Array<{ id: string; publicId: string }>,
): string | null {
  const match = orgProjects.find(
    (p) => p.publicId === publicIdOrId || p.id === publicIdOrId,
  );
  return match?.id ?? null;
}
