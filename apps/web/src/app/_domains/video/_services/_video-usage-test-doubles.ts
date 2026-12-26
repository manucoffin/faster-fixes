import { vi } from "vitest";

type VideoRow = { id?: string; organizationId: string; size: bigint };
type VideoQuery = {
  where: { project: { organizationId: string }; id?: { not: string } };
};

/** The count and the sum of sizes a Video quota reads, over the given rows. */
export function fakeVideoUsage(videos: () => VideoRow[]) {
  const inOrganization = ({ where }: VideoQuery) =>
    videos().filter(
      (video) =>
        video.organizationId === where.project.organizationId &&
        (!where.id || video.id !== where.id.not),
    );

  return {
    count: vi.fn(async (query: VideoQuery) => inOrganization(query).length),
    aggregate: vi.fn(async (query: VideoQuery) => {
      const rows = inOrganization(query);
      return {
        _sum: {
          size: rows.length
            ? rows.reduce((sum, video) => sum + video.size, 0n)
            : null,
        },
      };
    }),
  };
}
