import { ForbiddenError } from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

const deleteStorageObject = vi.fn();
vi.mock("@/server/storage/objects", () => ({ deleteStorageObject }));

const { updateOrganizationLogo } = await import("./update-organization-logo");

const INPUT = { organizationId: "org_1", userId: "user_1" };

function fakeDb({
  logo,
  isManager = true,
}: {
  logo: string | null;
  isManager?: boolean;
}) {
  return {
    member: {
      findFirst: vi.fn().mockResolvedValue(isManager ? { id: "m_1" } : null),
    },
    organization: { findUniqueOrThrow: vi.fn().mockResolvedValue({ logo }) },
  } as unknown as NonNullable<Parameters<typeof updateOrganizationLogo>[1]>;
}

beforeEach(() => {
  deleteStorageObject.mockReset();
});

describe("updateOrganizationLogo", () => {
  const key = "organization-logos/org_1/1700000000000.webp";

  it("deletes the previous logo of the Organization", async () => {
    await updateOrganizationLogo(INPUT, fakeDb({ logo: key }));

    expect(deleteStorageObject).toHaveBeenCalledExactlyOnceWith({ key });
  });

  it.each([
    "feedback-screenshots/project_1/shot.png",
    "organization-logos/org_2/1700000000000.webp",
    "organization-logos/org_1/../../feedback-screenshots/shot.png",
    null,
  ])("deletes nothing when the logo is %s", async (logo) => {
    await updateOrganizationLogo(INPUT, fakeDb({ logo }));

    expect(deleteStorageObject).not.toHaveBeenCalled();
  });

  it("refuses a caller who is not an owner or admin Member", async () => {
    await expect(
      updateOrganizationLogo(INPUT, fakeDb({ logo: key, isManager: false })),
    ).rejects.toThrow(ForbiddenError);
    expect(deleteStorageObject).not.toHaveBeenCalled();
  });
});
