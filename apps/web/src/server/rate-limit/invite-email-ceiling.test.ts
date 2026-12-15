import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => {
  type Row = { count: number; lastRequest: bigint };
  const rows = new Map<string, Row>();
  return {
    rows,
    subscription: { findFirst: vi.fn() },
    rateLimit: {
      findUnique: vi.fn(
        async ({ where }: { where: { key: string } }) =>
          rows.get(where.key) ?? null,
      ),
    },
    // The limiter's atomic upsert, played on the map: reset past the window,
    // increment within it.
    $queryRaw: vi.fn(
      async (_sql: TemplateStringsArray, ...values: unknown[]) => {
        const key = values[1] as string;
        const now = values[2] as bigint;
        const windowStart = values[3] as bigint;
        const row = rows.get(key);
        const next =
          !row || row.lastRequest < windowStart
            ? { count: 1, lastRequest: now }
            : { count: row.count + 1, lastRequest: row.lastRequest };
        rows.set(key, next);
        return [next];
      },
    ),
  };
});

vi.mock("@workspace/db", () => ({ prisma: db }));

const { chargeInviteEmailCeiling, getInviteEmailCeiling } =
  await import("./invite-email-ceiling");

const NOW = new Date("2026-12-15T10:00:00.000Z");
const HOUR = 3_600_000;

async function chargeTimes(count: number, organizationId = "org_1") {
  let last = null;
  for (let index = 0; index < count; index += 1) {
    last = await chargeInviteEmailCeiling(organizationId);
  }
  return last;
}

beforeEach(() => {
  db.rows.clear();
  db.subscription.findFirst.mockResolvedValue(null);
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("chargeInviteEmailCeiling", () => {
  it("allows the free Plan's twentieth Invite email of the day and refuses the next", async () => {
    await expect(chargeTimes(20)).resolves.toMatchObject({ allowed: true });

    await expect(chargeInviteEmailCeiling("org_1")).resolves.toMatchObject({
      allowed: false,
      limit: 20,
      resetAt: NOW.getTime() + 24 * HOUR,
    });
  });

  it("applies the paid Plan's level", async () => {
    db.subscription.findFirst.mockResolvedValue({
      plan: "pro",
      status: "active",
      periodStart: NOW,
      createdAt: NOW,
    });

    await expect(chargeTimes(200)).resolves.toMatchObject({
      allowed: true,
      limit: 200,
    });
  });

  it("starts again 24 hours after the window opened", async () => {
    await chargeTimes(21);
    vi.setSystemTime(NOW.getTime() + 24 * HOUR + 1);

    await expect(chargeInviteEmailCeiling("org_1")).resolves.toMatchObject({
      allowed: true,
      remaining: 19,
    });
  });

  it("counts each Organization apart", async () => {
    await chargeTimes(21, "org_2");

    await expect(chargeInviteEmailCeiling("org_1")).resolves.toMatchObject({
      allowed: true,
    });
  });

  it("counts nothing and refuses nothing off the cloud", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");

    await expect(chargeInviteEmailCeiling("org_1")).resolves.toBeNull();
    expect(db.rows.size).toBe(0);
  });
});

describe("getInviteEmailCeiling", () => {
  it("reads what is used and when it resets, without charging", async () => {
    await chargeTimes(3);
    vi.setSystemTime(NOW.getTime() + 2 * HOUR);

    await expect(getInviteEmailCeiling("org_1", "free")).resolves.toEqual({
      limit: 20,
      used: 3,
      resetsAt: new Date("2026-12-16T10:00:00.000Z"),
    });
    await expect(getInviteEmailCeiling("org_1", "free")).resolves.toEqual({
      limit: 20,
      used: 3,
      resetsAt: new Date("2026-12-16T10:00:00.000Z"),
    });
  });

  it("reads nothing used before any Invite email or past the window", async () => {
    await expect(getInviteEmailCeiling("org_1", "agency")).resolves.toEqual({
      limit: 1_000,
      used: 0,
      resetsAt: null,
    });

    await chargeTimes(2);
    vi.setSystemTime(NOW.getTime() + 25 * HOUR);

    await expect(getInviteEmailCeiling("org_1", "free")).resolves.toEqual({
      limit: 20,
      used: 0,
      resetsAt: null,
    });
  });

  it("never reads past the ceiling", async () => {
    await chargeTimes(25);

    await expect(getInviteEmailCeiling("org_1", "free")).resolves.toMatchObject(
      { used: 20 },
    );
  });

  it("has no ceiling off the cloud", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");

    await expect(getInviteEmailCeiling("org_1", "pro")).resolves.toEqual({
      limit: null,
      used: 0,
      resetsAt: null,
    });
  });
});
