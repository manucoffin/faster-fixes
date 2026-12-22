import { ForbiddenError } from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getAttachmentStorageUsage } =
  await import("./get-attachment-storage-usage");

type FakeDb = NonNullable<Parameters<typeof getAttachmentStorageUsage>[1]>;

function fakeDb({
  isMember = true,
  plan = null,
  sums = [],
}: {
  isMember?: boolean;
  plan?: string | null;
  sums?: { state: string; _sum: { size: number } }[];
} = {}) {
  return {
    member: {
      findFirst: vi
        .fn()
        .mockResolvedValue(isMember ? { id: "member_1" } : null),
    },
    subscription: {
      findFirst: vi
        .fn()
        .mockResolvedValue(plan ? { plan, status: "active" } : null),
    },
    attachment: { groupBy: vi.fn().mockResolvedValue(sums) },
  } as unknown as FakeDb;
}

const INPUT = { organizationId: "org_1", userId: "user_1" };

describe("getAttachmentStorageUsage", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("shows the Plan's limit and the bytes of the ready Attachments, uploads in progress left out", async () => {
    const db = fakeDb({
      plan: "pro",
      sums: [
        { state: "ready", _sum: { size: 1_250_000_000 } },
        { state: "uploading", _sum: { size: 20_000_000 } },
      ],
    });

    await expect(getAttachmentStorageUsage(INPUT, db)).resolves.toEqual({
      limit: 5_000_000_000,
      used: 1_250_000_000,
    });
  });

  it("shows nothing on a self-hosted instance", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");

    await expect(getAttachmentStorageUsage(INPUT, fakeDb())).resolves.toBe(
      null,
    );
  });

  it("refuses a User who is not a Member of the Organization", async () => {
    await expect(
      getAttachmentStorageUsage(INPUT, fakeDb({ isMember: false })),
    ).rejects.toThrow(ForbiddenError);
  });
});
