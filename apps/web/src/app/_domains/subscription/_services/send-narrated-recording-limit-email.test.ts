import type { Mailer, MailOptions } from "@/lib/mailer/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendNarratedRecordingLimitEmail } from "./send-narrated-recording-limit-email";

type FakeDb = NonNullable<
  Parameters<typeof sendNarratedRecordingLimitEmail>[1]
>;

// A monthly period started on 2026-11-10; "now" is within it, and the month
// starts again on 2026-12-10.
const PERIOD_START = new Date("2026-11-10T08:00:00.000Z");
const NOW = new Date("2026-12-01T12:00:00.000Z");
const NEXT_MONTH = new Date("2026-12-15T12:00:00.000Z");

type Usage = { organizationId: string; createdAt: Date };
type Notice = { organizationId: string; windowKey: string };

type UsageQuery = {
  where: { organizationId: string; createdAt: { gte: Date } };
};
type FeedbackQuery = { where: { project: { organizationId: string } } };

// The state the fake reads and writes, so a test can change the usage between
// calls and read the notices the service claimed.
function fakeWorld({
  plan = null as "pro" | "agency" | null,
  owners = ["ada@acme.test"],
  narratedFeedbacks = 0,
  usages = [] as Usage[],
} = {}) {
  const world = {
    narratedFeedbacks,
    usages,
    notices: [] as Notice[],
    sent: [] as MailOptions[],
  };

  const db = {
    subscription: {
      findFirst: vi.fn().mockResolvedValue(
        plan && {
          plan,
          status: "active",
          periodStart: PERIOD_START,
          periodEnd: null,
          createdAt: PERIOD_START,
        },
      ),
    },
    narratedRecordingUsage: {
      count: vi.fn(({ where }: UsageQuery) =>
        Promise.resolve(
          world.usages.filter(
            (usage) =>
              usage.organizationId === where.organizationId &&
              usage.createdAt >= where.createdAt.gte,
          ).length,
        ),
      ),
    },
    feedback: {
      count: vi.fn(({ where }: FeedbackQuery) =>
        Promise.resolve(
          where.project.organizationId === "org_1"
            ? world.narratedFeedbacks
            : 0,
        ),
      ),
    },
    organization: {
      findUnique: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(
          where.id === "org_1"
            ? {
                name: "Acme",
                members: owners.map((email) => ({ user: { email } })),
              }
            : null,
        ),
      ),
    },
    // Applies the unique pair in memory, as the database would.
    narratedRecordingLimitNotice: {
      createMany: vi.fn(({ data }: { data: Notice[] }) => {
        const fresh = data.filter(
          (notice) =>
            !world.notices.some(
              (claimed) =>
                claimed.organizationId === notice.organizationId &&
                claimed.windowKey === notice.windowKey,
            ),
        );
        world.notices.push(...fresh);
        return Promise.resolve({ count: fresh.length });
      }),
    },
  } as unknown as FakeDb;

  const mail: Mailer = {
    emails: {
      send: vi.fn((options: MailOptions) => {
        world.sent.push(options);
        return Promise.resolve({ success: true, message: "sent" });
      }),
    },
  };

  return { world, db, mail };
}

function usedThisMonth(count: number, organizationId = "org_1") {
  return Array.from({ length: count }, (_, index) => ({
    organizationId,
    createdAt: new Date(PERIOD_START.getTime() + index * 1000),
  }));
}

const input = { organizationId: "org_1" };

describe("sendNarratedRecordingLimitEmail", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.stubEnv("BASE_URL", "https://app.test");
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("claims the notice and emails every owner at the pro count", async () => {
    const { world, db, mail } = fakeWorld({
      plan: "pro",
      owners: ["ada@acme.test", "Grace@Acme.test "],
      usages: usedThisMonth(50),
    });

    await expect(
      sendNarratedRecordingLimitEmail(input, db, mail),
    ).resolves.toEqual({
      sent: true,
      windowKey: PERIOD_START.toISOString(),
      delivered: 2,
      failed: 0,
    });
    expect(world.notices).toEqual([
      { organizationId: "org_1", windowKey: PERIOD_START.toISOString() },
    ]);
    expect(world.sent.map(({ to }) => to)).toEqual([
      "ada@acme.test",
      "grace@acme.test",
    ]);
  });

  it("states the month, the date it starts again and the billing link", async () => {
    const { world, db, mail } = fakeWorld({
      plan: "pro",
      usages: usedThisMonth(50),
    });

    await sendNarratedRecordingLimitEmail(input, db, mail);

    const [email] = world.sent;
    expect(email?.subject).toBe("Narrated recording limit reached");
    expect(email?.body).toContain("50 narrated recordings for this month");
    expect(email?.body).toContain("December 10, 2026");
    expect(email?.body).toContain("https://app.test/organization/billing");
  });

  it("sends nothing on a second call in the same month", async () => {
    const { world, db, mail } = fakeWorld({
      plan: "pro",
      usages: usedThisMonth(50),
    });

    await sendNarratedRecordingLimitEmail(input, db, mail);
    // A send that overshot the count by one in the same month.
    world.usages.push(...usedThisMonth(1));

    await expect(
      sendNarratedRecordingLimitEmail(input, db, mail),
    ).resolves.toEqual({ sent: false, reason: "already_sent" });
    expect(world.sent).toHaveLength(1);
  });

  it("sends once when two calls reach the count together", async () => {
    const { world, db, mail } = fakeWorld({
      plan: "agency",
      usages: usedThisMonth(200),
    });

    await Promise.all([
      sendNarratedRecordingLimitEmail(input, db, mail),
      sendNarratedRecordingLimitEmail(input, db, mail),
    ]);

    expect(world.sent).toHaveLength(1);
  });

  it("sends again the next month on a paid Plan", async () => {
    const { world, db, mail } = fakeWorld({
      plan: "pro",
      usages: usedThisMonth(50),
    });
    await sendNarratedRecordingLimitEmail(input, db, mail);

    vi.setSystemTime(NEXT_MONTH);
    world.usages.push(
      ...Array.from({ length: 50 }, () => ({
        organizationId: "org_1",
        createdAt: new Date("2026-12-11T00:00:00.000Z"),
      })),
    );

    await expect(
      sendNarratedRecordingLimitEmail(input, db, mail),
    ).resolves.toMatchObject({
      sent: true,
      windowKey: "2026-12-10T08:00:00.000Z",
    });
    expect(world.sent).toHaveLength(2);
  });

  it("states the total and no date on the free Plan", async () => {
    const { world, db, mail } = fakeWorld({ narratedFeedbacks: 5 });

    await expect(
      sendNarratedRecordingLimitEmail(input, db, mail),
    ).resolves.toMatchObject({ sent: true, windowKey: "total" });

    const [email] = world.sent;
    expect(email?.body).toContain("total of 5 narrated recordings");
    expect(email?.body).not.toContain("starts again on");
  });

  it("never sends twice on the free Plan, also after a place was freed and the total reached five again", async () => {
    const { world, db, mail } = fakeWorld({ narratedFeedbacks: 5 });
    await sendNarratedRecordingLimitEmail(input, db, mail);

    world.narratedFeedbacks = 4;
    await expect(
      sendNarratedRecordingLimitEmail(input, db, mail),
    ).resolves.toEqual({ sent: false, reason: "not_reached" });
    vi.setSystemTime(NEXT_MONTH);
    world.narratedFeedbacks = 5;

    await expect(
      sendNarratedRecordingLimitEmail(input, db, mail),
    ).resolves.toEqual({ sent: false, reason: "already_sent" });
    expect(world.sent).toHaveLength(1);
  });

  it("sends nothing and claims nothing when the count is no longer reached", async () => {
    const { world, db, mail } = fakeWorld({ narratedFeedbacks: 4 });

    await expect(
      sendNarratedRecordingLimitEmail(input, db, mail),
    ).resolves.toEqual({ sent: false, reason: "not_reached" });
    expect(world.notices).toEqual([]);
    expect(world.sent).toEqual([]);
  });

  it("sends nothing and does not fail for an Organization with no owner", async () => {
    const { world, db, mail } = fakeWorld({
      plan: "pro",
      owners: [],
      usages: usedThisMonth(50),
    });

    await expect(
      sendNarratedRecordingLimitEmail(input, db, mail),
    ).resolves.toEqual({ sent: false, reason: "no_owner" });
    expect(world.sent).toEqual([]);
  });

  it("tells the other owners when the mailer refuses one address", async () => {
    const { world, db, mail } = fakeWorld({
      plan: "pro",
      owners: ["ada@acme.test", "grace@acme.test"],
      usages: usedThisMonth(50),
    });
    vi.mocked(mail.emails.send).mockRejectedValueOnce(new Error("bounced"));

    await expect(
      sendNarratedRecordingLimitEmail(input, db, mail),
    ).resolves.toMatchObject({ sent: true, delivered: 1, failed: 1 });
    expect(world.sent.map(({ to }) => to)).toEqual(["grace@acme.test"]);
  });

  it("sends nothing off the cloud", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const { world, db, mail } = fakeWorld({ narratedFeedbacks: 50 });

    await expect(
      sendNarratedRecordingLimitEmail(input, db, mail),
    ).resolves.toEqual({ sent: false, reason: "not_reached" });
    expect(world.sent).toEqual([]);
  });
});
