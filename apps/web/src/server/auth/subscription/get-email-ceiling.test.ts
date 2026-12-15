import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getEmailCeiling } from "./get-email-ceiling";
import { recordEmailCeilingUnit } from "./record-email-ceiling-unit";

type FakeDb = Parameters<typeof getEmailCeiling>[1];

type SubscriptionRow = {
  plan: string;
  status: string;
  periodStart: Date | null;
  createdAt: Date;
};

type UnitRow = { organizationId: string; kind: string; createdAt: Date };

const NOW = new Date("2026-12-15T12:00:00.000Z");
// A monthly billing period that started on 2026-12-03 and ends on 2027-01-03.
const PERIOD_START = new Date("2026-12-03T08:00:00.000Z");

/** The Email ceiling table and the Subscription, as the services read them. */
function fakeWorld({
  subscription = null,
  units = [],
  override = null,
}: {
  subscription?: SubscriptionRow | null;
  units?: UnitRow[];
  override?: number | null;
} = {}) {
  const rows = [...units];
  const db = {
    organization: {
      findUnique: vi.fn(async () => ({ emailCeilingOverride: override })),
    },
    subscription: {
      findFirst: vi.fn().mockImplementation(async () => subscription),
    },
    emailCeilingUnit: {
      count: vi.fn(
        async ({
          where,
        }: {
          where: { organizationId: string; createdAt: { gte: Date } };
        }) =>
          rows.filter(
            (row) =>
              row.organizationId === where.organizationId &&
              row.createdAt >= where.createdAt.gte,
          ).length,
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: { organizationId: string; kind: string };
        }) => {
          const row = { ...data, createdAt: new Date() };
          rows.push(row);
          return row;
        },
      ),
    },
  };
  return { db: db as unknown as FakeDb, rows };
}

function sentAt(count: number, createdAt: Date, organizationId = "org_1") {
  return Array.from({ length: count }, () => ({
    organizationId,
    kind: "reviewer_notification",
    createdAt,
  }));
}

const PRO: SubscriptionRow = {
  plan: "pro",
  status: "active",
  periodStart: PERIOD_START,
  createdAt: new Date("2026-06-03T08:00:00.000Z"),
};

describe("getEmailCeiling", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("counts the free Plan's emails of the calendar month against 100", async () => {
    const { db } = fakeWorld({
      units: [
        ...sentAt(3, new Date("2026-11-30T23:59:59.999Z")),
        ...sentAt(7, new Date("2026-12-01T00:00:00.000Z")),
      ],
    });

    await expect(getEmailCeiling("org_1", db)).resolves.toEqual({
      allowed: true,
      limit: 100,
      used: 7,
      resetsAt: new Date("2027-01-01T00:00:00.000Z"),
    });
  });

  it("counts a paid Plan's emails of the billing period", async () => {
    const { db } = fakeWorld({
      subscription: PRO,
      units: [
        ...sentAt(4, new Date("2026-12-02T08:00:00.000Z")),
        ...sentAt(2, PERIOD_START),
      ],
    });

    await expect(getEmailCeiling("org_1", db)).resolves.toEqual({
      allowed: true,
      limit: 5_000,
      used: 2,
      resetsAt: new Date("2027-01-03T08:00:00.000Z"),
    });
  });

  it("stops the emails once the ceiling is reached", async () => {
    const { db } = fakeWorld({ units: sentAt(100, NOW) });

    await expect(getEmailCeiling("org_1", db)).resolves.toMatchObject({
      allowed: false,
      limit: 100,
      used: 100,
    });
  });

  it("applies the new Plan's level at once after a Plan change", async () => {
    // Moving to Agency starts a new billing period today: the count is what
    // the rows of that period say.
    const { db } = fakeWorld({
      subscription: {
        plan: "agency",
        status: "active",
        periodStart: new Date("2026-12-15T09:00:00.000Z"),
        createdAt: new Date("2026-12-15T09:00:00.000Z"),
      },
      units: [
        ...sentAt(100, new Date("2026-12-10T00:00:00.000Z")),
        ...sentAt(1, new Date("2026-12-15T10:00:00.000Z")),
      ],
    });

    await expect(getEmailCeiling("org_1", db)).resolves.toEqual({
      allowed: true,
      limit: 25_000,
      used: 1,
      resetsAt: new Date("2027-01-15T09:00:00.000Z"),
    });
  });

  it("falls back to the free Plan's level when the Subscription lapsed", async () => {
    const { db } = fakeWorld({
      subscription: { ...PRO, status: "unpaid" },
      units: sentAt(100, new Date("2026-12-01T00:00:00.000Z")),
    });

    await expect(getEmailCeiling("org_1", db)).resolves.toMatchObject({
      allowed: false,
      limit: 100,
      resetsAt: new Date("2027-01-01T00:00:00.000Z"),
    });
  });

  it("replaces the Plan's level with the override, upward", async () => {
    const { db } = fakeWorld({ units: sentAt(100, NOW), override: 300 });

    await expect(getEmailCeiling("org_1", db)).resolves.toEqual({
      allowed: true,
      limit: 300,
      used: 100,
      resetsAt: new Date("2027-01-01T00:00:00.000Z"),
    });
  });

  it("replaces the Plan's level with the override, downward", async () => {
    const { db } = fakeWorld({
      subscription: PRO,
      units: sentAt(20, NOW),
      override: 20,
    });

    await expect(getEmailCeiling("org_1", db)).resolves.toMatchObject({
      allowed: false,
      limit: 20,
      used: 20,
    });
  });

  it("keeps the override through a Plan change", async () => {
    const { db } = fakeWorld({
      subscription: { ...PRO, plan: "agency" },
      units: sentAt(1, NOW),
      override: 50,
    });

    await expect(getEmailCeiling("org_1", db)).resolves.toMatchObject({
      limit: 50,
    });
  });

  it("has no ceiling off the cloud and always answers yes", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const { db } = fakeWorld({ units: sentAt(500, NOW) });

    await expect(getEmailCeiling("org_1", db)).resolves.toEqual({
      allowed: true,
      limit: null,
      used: 0,
      resetsAt: null,
    });
  });
});

describe("recordEmailCeilingUnit", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("raises the use of the current period and of no other", async () => {
    const { db } = fakeWorld({ subscription: PRO });

    await recordEmailCeilingUnit("org_1", "invite", db);

    await expect(getEmailCeiling("org_1", db)).resolves.toMatchObject({
      used: 1,
    });
    vi.setSystemTime(new Date("2027-01-03T08:00:00.000Z"));
    await expect(getEmailCeiling("org_1", db)).resolves.toMatchObject({
      used: 0,
      resetsAt: new Date("2027-02-03T08:00:00.000Z"),
    });
  });

  it("raises the use of its own Organization only", async () => {
    const { db } = fakeWorld();

    await recordEmailCeilingUnit("org_2", "reviewer_notification", db);

    await expect(getEmailCeiling("org_1", db)).resolves.toMatchObject({
      used: 0,
    });
  });

  it("records the Organization, the time and the kind, and nothing else", async () => {
    const { db, rows } = fakeWorld();

    await recordEmailCeilingUnit("org_1", "invite", db);

    expect(rows).toEqual([
      { organizationId: "org_1", kind: "invite", createdAt: NOW },
    ]);
  });

  it("announces the ceiling with the unit that reaches it, and not before", async () => {
    const { db } = fakeWorld({ units: sentAt(98, NOW) });
    const announced: string[] = [];
    const announce = async (organizationId: string) => {
      announced.push(organizationId);
    };

    await recordEmailCeilingUnit("org_1", "invite", db, announce);
    expect(announced).toEqual([]);
    await recordEmailCeilingUnit(
      "org_1",
      "reviewer_notification",
      db,
      announce,
    );
    expect(announced).toEqual(["org_1"]);
  });

  it("records nothing off the cloud", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const { db, rows } = fakeWorld();

    await recordEmailCeilingUnit("org_1", "invite", db);

    expect(rows).toEqual([]);
  });
});
