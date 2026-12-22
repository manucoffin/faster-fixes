import { rateLimitKey } from "@/server/rate-limit/check-rate-limit";
import { describe, expect, it, vi } from "vitest";

import { getOpenFeedbackPause } from "./get-open-feedback-pause";

type FakeDb = NonNullable<Parameters<typeof getOpenFeedbackPause>[1]>;

const NOW = new Date("2026-12-17T12:00:00.000Z");
const HOUR = 3_600_000;
const INPUT = { projectId: "project_1", userId: "user_1" };

function fakeDb({
  role = "member" as string | null,
  project = { organizationId: "org_1" } as { organizationId: string } | null,
  openSubmissions = null as { count: number; startedMsAgo: number } | null,
} = {}) {
  return {
    project: { findUnique: vi.fn().mockResolvedValue(project) },
    member: {
      findFirst: vi.fn().mockResolvedValue(role ? { role } : null),
    },
    rateLimit: {
      findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
        openSubmissions &&
        where.key === rateLimitKey("project_1", "open:submit")
          ? {
              count: openSubmissions.count,
              lastRequest: BigInt(NOW.getTime() - openSubmissions.startedMsAgo),
            }
          : null,
      ),
    },
  } as unknown as FakeDb;
}

function read(options: Parameters<typeof fakeDb>[0]) {
  return getOpenFeedbackPause(INPUT, fakeDb(options), NOW);
}

describe("getOpenFeedbackPause", () => {
  it("is not paused before any open submission of the hour", async () => {
    await expect(read({})).resolves.toEqual({ paused: false });
  });

  it("is not paused below the hour's 100 open submissions", async () => {
    await expect(
      read({ openSubmissions: { count: 99, startedMsAgo: 10 * 60_000 } }),
    ).resolves.toEqual({ paused: false });
  });

  it("is paused until the window ends once the 100 are used", async () => {
    await expect(
      read({ openSubmissions: { count: 100, startedMsAgo: 10 * 60_000 } }),
    ).resolves.toEqual({
      paused: true,
      resumesAt: new Date(NOW.getTime() + 50 * 60_000),
      canManage: false,
    });
  });

  it("stays paused past the budget, refused submissions included", async () => {
    await expect(
      read({ openSubmissions: { count: 140, startedMsAgo: 59 * 60_000 } }),
    ).resolves.toMatchObject({
      paused: true,
      resumesAt: new Date(NOW.getTime() + 60_000),
    });
  });

  it("is no longer paused once the window is over", async () => {
    await expect(
      read({ openSubmissions: { count: 140, startedMsAgo: HOUR } }),
    ).resolves.toEqual({ paused: false });
  });

  it.each([
    ["owner", true],
    ["admin", true],
    ["member", false],
  ])(
    "shows the notice to a %s, who may manage Open origins: %s",
    async (role, canManage) => {
      await expect(
        read({ role, openSubmissions: { count: 100, startedMsAgo: 0 } }),
      ).resolves.toMatchObject({ paused: true, canManage });
    },
  );

  it("shows nothing to a User outside the Organization", async () => {
    await expect(
      read({ role: null, openSubmissions: { count: 100, startedMsAgo: 0 } }),
    ).resolves.toEqual({ paused: false });
  });

  it("shows nothing for an unknown Project", async () => {
    await expect(
      read({ project: null, openSubmissions: { count: 100, startedMsAgo: 0 } }),
    ).resolves.toEqual({ paused: false });
  });
});
