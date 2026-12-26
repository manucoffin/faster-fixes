import { describe, expect, it, vi } from "vitest";

// The storage adapter builds its R2 client at import time, so it is replaced at
// the module boundary. Everything else the service touches is injected.
vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn(),
}));

const { listFeedbacks } = await import("./list-feedbacks");

type FakeDb = NonNullable<Parameters<typeof listFeedbacks>[1]>;

const ORGANIZATION_PROJECTS = [{ id: "project_1", publicId: "proj_public_1" }];

describe("listFeedbacks", () => {
  it("narrows the read to the requested status and page url", async () => {
    const db = {
      feedback: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as FakeDb;

    await listFeedbacks(
      {
        project: "proj_public_1",
        coveredProjects: ORGANIZATION_PROJECTS,
        status: "resolved",
        pageUrl: "https://client.test/checkout",
      },
      db,
    );

    expect(db.feedback.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          projectId: "project_1",
          status: "resolved",
          pageUrl: "https://client.test/checkout",
        },
      }),
    );
  });
});
