import { beforeEach, describe, expect, it, vi } from "vitest";

const deleteAssets = vi.fn<(assetIds: string[]) => Promise<void>>();
vi.mock("@/server/storage/delete-assets", () => ({ deleteAssets }));
const freeAttachmentFiles = vi.fn<(files: unknown[]) => Promise<void>>();
vi.mock("@/server/storage/attachment-files", () => ({ freeAttachmentFiles }));
vi.mock("@/server/storage/objects", () => ({ deleteStorageObject: vi.fn() }));

const { deleteMemberlessOrganizations } =
  await import("./delete-memberless-organizations");

type Options = Parameters<typeof deleteMemberlessOrganizations>[1];
type FakeDb = NonNullable<Options["db"]>;

/** Deletes every Organization but the ones a Member joined since the read. */
function fakeDb({ joined = [] as string[] } = {}) {
  return {
    organization: {
      deleteMany: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({ count: joined.includes(where.id) ? 0 : 1 }),
      ),
    },
  } as unknown as FakeDb;
}

const expireTestimonialRequest = vi.fn<Options["expireTestimonialRequest"]>(
  async () => null,
);

const organization = (id: string) => ({
  id,
  files: { assetIds: [`shot_${id}`], attachmentFiles: [], logoKey: null },
});

describe("deleteMemberlessOrganizations", () => {
  beforeEach(() => {
    deleteAssets.mockReset().mockResolvedValue();
    freeAttachmentFiles.mockReset().mockResolvedValue();
    expireTestimonialRequest.mockClear();
  });

  it("deletes each Organization that still has no Member, then frees its files", async () => {
    const db = fakeDb();

    await deleteMemberlessOrganizations(
      [organization("org_1"), organization("org_2")],
      { expireTestimonialRequest, db },
    );

    expect(db.organization.deleteMany).toHaveBeenCalledWith({
      where: { id: "org_1", members: { none: {} } },
    });
    expect(db.organization.deleteMany).toHaveBeenCalledWith({
      where: { id: "org_2", members: { none: {} } },
    });
    expect(deleteAssets).toHaveBeenCalledWith(["shot_org_1"]);
    expect(deleteAssets).toHaveBeenCalledWith(["shot_org_2"]);
    expect(
      vi.mocked(db.organization.deleteMany).mock.invocationCallOrder[0],
    ).toBeLessThan(deleteAssets.mock.invocationCallOrder[0]!);
  });

  it("keeps an Organization a Member joined since the read, files included", async () => {
    const db = fakeDb({ joined: ["org_1"] });

    await deleteMemberlessOrganizations(
      [organization("org_1"), organization("org_2")],
      { expireTestimonialRequest, db },
    );

    expect(deleteAssets).toHaveBeenCalledExactlyOnceWith(["shot_org_2"]);
  });

  it("closes the pending Testimonial request of each Organization before deleting it", async () => {
    const db = fakeDb();

    await deleteMemberlessOrganizations([organization("org_1")], {
      expireTestimonialRequest,
      db,
    });

    expect(expireTestimonialRequest).toHaveBeenCalledExactlyOnceWith({
      organizationId: "org_1",
      now: expect.any(Date),
    });
    expect(expireTestimonialRequest.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(db.organization.deleteMany).mock.invocationCallOrder[0]!,
    );
  });

  it("logs a failure and goes on with the next Organization", async () => {
    const db = fakeDb();
    deleteAssets.mockRejectedValueOnce(new Error("database unreachable"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      deleteMemberlessOrganizations(
        [organization("org_1"), organization("org_2")],
        { expireTestimonialRequest, db },
      ),
    ).resolves.toBeUndefined();

    expect(logged).toHaveBeenCalled();
    expect(deleteAssets).toHaveBeenCalledWith(["shot_org_2"]);
    logged.mockRestore();
  });
});
