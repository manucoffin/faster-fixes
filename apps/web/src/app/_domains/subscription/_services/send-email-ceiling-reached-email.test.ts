import type { Mailer, MailOptions } from "@/lib/mailer/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmailCeilingReachedEmail } from "./send-email-ceiling-reached-email";

type FakeDb = NonNullable<Parameters<typeof sendEmailCeilingReachedEmail>[1]>;

// Free Plan: the period is the UTC calendar month.
const NOW = new Date("2026-12-15T12:00:00.000Z");
const NEXT_MONTH = new Date("2027-01-20T12:00:00.000Z");

type Unit = { organizationId: string; createdAt: Date };
type Notice = { organizationId: string; periodKey: string };
type Member = { role: string; email: string };

// The state the fake reads and writes, so a test can change the use or the
// override between calls and read the notices the service claimed.
function fakeWorld({
  members = [
    { role: "owner", email: "ada@acme.test" },
    { role: "admin", email: "Grace@Acme.test " },
    { role: "member", email: "linus@acme.test" },
  ] as Member[],
  units = [] as Unit[],
  override = null as number | null,
} = {}) {
  const world = {
    units,
    override,
    notices: [] as Notice[],
    sent: [] as MailOptions[],
  };

  const db = {
    subscription: { findFirst: vi.fn().mockResolvedValue(null) },
    emailCeilingUnit: {
      count: vi.fn(
        async ({
          where,
        }: {
          where: { organizationId: string; createdAt: { gte: Date } };
        }) =>
          world.units.filter(
            (unit) =>
              unit.organizationId === where.organizationId &&
              unit.createdAt >= where.createdAt.gte,
          ).length,
      ),
    },
    organization: {
      findUnique: vi.fn(
        async ({
          where,
          select,
        }: {
          where: { id: string };
          select: {
            members?: { where: { role: { in: string[] } } };
          };
        }) => {
          if (where.id !== "org_1") return null;
          const roles = select.members?.where.role.in ?? [];
          return {
            name: "Acme",
            emailCeilingOverride: world.override,
            members: members
              .filter((member) => roles.includes(member.role))
              .map((member) => ({ user: { email: member.email } })),
          };
        },
      ),
    },
    // Applies the unique pair in memory, as the database would.
    emailCeilingNotice: {
      createMany: vi.fn(async ({ data }: { data: Notice[] }) => {
        const fresh = data.filter(
          (notice) =>
            !world.notices.some(
              (claimed) =>
                claimed.organizationId === notice.organizationId &&
                claimed.periodKey === notice.periodKey,
            ),
        );
        world.notices.push(...fresh);
        return { count: fresh.length };
      }),
    },
  } as unknown as FakeDb;

  const mail: Mailer = {
    emails: {
      send: vi.fn(async (options: MailOptions) => {
        world.sent.push(options);
        return { success: true, message: "sent" };
      }),
    },
  };

  return { world, db, mail };
}

function sentAt(count: number, createdAt: Date) {
  return Array.from({ length: count }, () => ({
    organizationId: "org_1",
    createdAt,
  }));
}

const input = { organizationId: "org_1" };

describe("sendEmailCeilingReachedEmail", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.stubEnv("BASE_URL", "https://app.test");
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("emails every owner and admin, and no other Member, once the ceiling is reached", async () => {
    const { world, db, mail } = fakeWorld({ units: sentAt(100, NOW) });

    await expect(
      sendEmailCeilingReachedEmail(input, db, mail),
    ).resolves.toEqual({
      sent: true,
      periodKey: "2027-01-01T00:00:00.000Z",
      delivered: 2,
      failed: 0,
    });
    expect(world.sent.map(({ to }) => to)).toEqual([
      "ada@acme.test",
      "grace@acme.test",
    ]);
  });

  it("says emails to Reviewers stopped, with the limit and the reset date", async () => {
    const { world, db, mail } = fakeWorld({ units: sentAt(100, NOW) });

    await sendEmailCeilingReachedEmail(input, db, mail);

    const [email] = world.sent;
    expect(email?.subject).toBe("Emails to Reviewers have stopped");
    expect(email?.body).toContain("100");
    expect(email?.body).toContain("January 1, 2027");
    expect(email?.body).toContain("https://app.test/organization");
    expect(email?.text).toContain("January 1, 2027");
  });

  it("sends once per period however many emails are dropped after it", async () => {
    const { world, db, mail } = fakeWorld({ units: sentAt(100, NOW) });

    await sendEmailCeilingReachedEmail(input, db, mail);
    await Promise.all([
      sendEmailCeilingReachedEmail(input, db, mail),
      sendEmailCeilingReachedEmail(input, db, mail),
    ]);

    await expect(
      sendEmailCeilingReachedEmail(input, db, mail),
    ).resolves.toEqual({ sent: false, reason: "already_sent" });
    expect(world.sent).toHaveLength(2);
    expect(world.notices).toHaveLength(1);
  });

  it("sends again in a new period once the ceiling is reached again", async () => {
    const { world, db, mail } = fakeWorld({ units: sentAt(100, NOW) });
    await sendEmailCeilingReachedEmail(input, db, mail);

    vi.setSystemTime(NEXT_MONTH);
    await expect(
      sendEmailCeilingReachedEmail(input, db, mail),
    ).resolves.toEqual({ sent: false, reason: "not_reached" });
    world.units.push(...sentAt(100, new Date("2027-01-10T00:00:00.000Z")));

    await expect(
      sendEmailCeilingReachedEmail(input, db, mail),
    ).resolves.toMatchObject({
      sent: true,
      periodKey: "2027-02-01T00:00:00.000Z",
    });
    expect(world.sent).toHaveLength(4);
  });

  it("follows the override: reached below the Plan's level, not reached above it", async () => {
    const lowered = fakeWorld({ units: sentAt(10, NOW), override: 10 });
    await expect(
      sendEmailCeilingReachedEmail(input, lowered.db, lowered.mail),
    ).resolves.toMatchObject({ sent: true });

    const raised = fakeWorld({ units: sentAt(100, NOW), override: 1_000 });
    await expect(
      sendEmailCeilingReachedEmail(input, raised.db, raised.mail),
    ).resolves.toEqual({ sent: false, reason: "not_reached" });
    expect(raised.world.notices).toEqual([]);
  });

  it("sends nothing and claims nothing below the ceiling", async () => {
    const { world, db, mail } = fakeWorld({ units: sentAt(99, NOW) });

    await expect(
      sendEmailCeilingReachedEmail(input, db, mail),
    ).resolves.toEqual({ sent: false, reason: "not_reached" });
    expect(world.notices).toEqual([]);
    expect(world.sent).toEqual([]);
  });

  it("tells the others when the mailer refuses one address", async () => {
    const { world, db, mail } = fakeWorld({ units: sentAt(100, NOW) });
    vi.mocked(mail.emails.send).mockRejectedValueOnce(new Error("bounced"));

    await expect(
      sendEmailCeilingReachedEmail(input, db, mail),
    ).resolves.toMatchObject({ sent: true, delivered: 1, failed: 1 });
    expect(world.sent.map(({ to }) => to)).toEqual(["grace@acme.test"]);
  });

  it("sends nothing off the cloud, where there is no ceiling", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const { world, db, mail } = fakeWorld({ units: sentAt(500, NOW) });

    await expect(
      sendEmailCeilingReachedEmail(input, db, mail),
    ).resolves.toEqual({ sent: false, reason: "not_reached" });
    expect(world.sent).toEqual([]);
  });
});
