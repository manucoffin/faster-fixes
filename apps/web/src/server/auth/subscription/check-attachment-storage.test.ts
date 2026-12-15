import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkAttachmentStorage } from "./check-attachment-storage";

type FakeDb = Parameters<typeof checkAttachmentStorage>[2];

type AttachmentRow = { organizationId: string; size: number; state: string };

function fakeDb({
  plan = null,
  attachments = [],
}: {
  plan?: "pro" | "agency" | null;
  attachments?: AttachmentRow[];
}) {
  const db = {
    subscription: {
      findFirst: vi
        .fn()
        .mockResolvedValue(plan ? { plan, status: "active" } : null),
    },
    attachment: {
      groupBy: vi.fn(({ where }: { where: { organizationId: string } }) => {
        const sums = new Map<string, number>();
        for (const row of attachments) {
          if (row.organizationId !== where.organizationId) continue;
          sums.set(row.state, (sums.get(row.state) ?? 0) + row.size);
        }
        return Promise.resolve(
          [...sums].map(([state, size]) => ({ state, _sum: { size } })),
        );
      }),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
  return db as typeof db & FakeDb;
}

function attachment(size: number, state = "ready", organizationId = "org_1") {
  return { organizationId, size, state };
}

const MB = 1_000_000;
const GB = 1_000_000_000;

describe("checkAttachmentStorage", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    [null, 100 * MB],
    ["pro" as const, 5 * GB],
    ["agency" as const, 25 * GB],
  ])("lets the %s Plan fill its %d bytes and no more", async (plan, limit) => {
    const db = fakeDb({ plan, attachments: [attachment(limit - 10)] });

    await expect(checkAttachmentStorage("org_1", 10, db)).resolves.toEqual({
      allowed: true,
    });
    await expect(checkAttachmentStorage("org_1", 11, db)).resolves.toEqual({
      allowed: false,
      limit,
      current: limit - 10,
    });
  });

  it("counts the uploads still in progress beside the ready Attachments", async () => {
    const db = fakeDb({
      attachments: [attachment(60 * MB), attachment(30 * MB, "uploading")],
    });

    await expect(checkAttachmentStorage("org_1", 20 * MB, db)).resolves.toEqual(
      { allowed: false, limit: 100 * MB, current: 90 * MB },
    );
  });

  it("counts only the Organization's own Attachments", async () => {
    const db = fakeDb({ attachments: [attachment(99 * MB, "ready", "org_2")] });

    await expect(checkAttachmentStorage("org_1", 50 * MB, db)).resolves.toEqual(
      { allowed: true },
    );
  });

  it("locks the Organization's row before it reads the sums", async () => {
    const db = fakeDb({});

    await checkAttachmentStorage("org_1", MB, db);

    expect(db.$queryRaw).toHaveBeenCalledOnce();
    expect(db.$queryRaw.mock.calls[0]?.slice(1)).toEqual(["org_1"]);
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      db.attachment.groupBy.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("refuses nothing and reads nothing on a self-hosted instance", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const db = fakeDb({ attachments: [attachment(10 * GB)] });

    await expect(checkAttachmentStorage("org_1", GB, db)).resolves.toEqual({
      allowed: true,
    });
    expect(db.$queryRaw).not.toHaveBeenCalled();
    expect(db.attachment.groupBy).not.toHaveBeenCalled();
  });
});
