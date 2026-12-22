import type { Mailer, MailOptions } from "@/lib/mailer/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sendApiV1DeprecationReminders } from "./send-api-v1-deprecation-reminders";

type FakeDb = NonNullable<Parameters<typeof sendApiV1DeprecationReminders>[1]>;

const deprecation = {
  deprecatedAt: new Date("2027-01-12T00:00:00.000Z"),
  sunsetAt: new Date("2028-01-12T00:00:00.000Z"),
};
const DAY_MS = 24 * 60 * 60 * 1000;

type Token = {
  organizationId: string;
  name: string;
  tokenHash: string;
  tokenLastFour: string;
  lastV1CallAt: Date | null;
  revokedAt: Date | null;
  isActive: boolean;
  expiresAt: Date | null;
};
type Notice = { organizationId: string; sunsetAt: Date; moment: string };
type Endpoint = {
  organizationId: string;
  url: string;
  payloadVersion: number;
  disabledAt: Date | null;
};

function token(overrides: Partial<Token> = {}): Token {
  return {
    organizationId: "org_acme",
    name: "CI deploy",
    tokenHash: "secret-hash-never-sent",
    tokenLastFour: "a1b2",
    lastV1CallAt: null,
    revokedAt: null,
    isActive: true,
    expiresAt: null,
    ...overrides,
  };
}

const organizations: Record<
  string,
  { name: string; members: { role: string; email: string }[] }
> = {
  org_acme: {
    name: "Acme",
    members: [
      { role: "owner", email: "ada@acme.test" },
      { role: "admin", email: "Grace@Acme.test " },
      { role: "member", email: "linus@acme.test" },
    ],
  },
  org_globex: {
    name: "Globex",
    members: [{ role: "owner", email: "hank@globex.test" }],
  },
  org_initech: {
    name: "Initech",
    members: [{ role: "member", email: "peter@initech.test" }],
  },
};

// The state the fake reads and writes, so a test can change the tokens
// between runs and read the notices the service claimed.
function fakeWorld(tokens: Token[], endpoints: Endpoint[] = []) {
  const world = {
    tokens,
    endpoints,
    notices: [] as Notice[],
    sent: [] as MailOptions[],
  };

  const db = {
    agentToken: {
      findMany: vi.fn(
        async ({ where }: { where: { lastV1CallAt: { gte: Date } } }) =>
          world.tokens.filter(
            (candidate) =>
              candidate.lastV1CallAt &&
              candidate.lastV1CallAt >= where.lastV1CallAt.gte &&
              !candidate.revokedAt &&
              candidate.isActive,
          ),
      ),
    },
    webhookEndpoint: {
      findMany: vi.fn(
        async ({
          where,
        }: {
          where: { payloadVersion: number; disabledAt: null };
        }) =>
          world.endpoints
            .filter(
              (endpoint) =>
                endpoint.payloadVersion === where.payloadVersion &&
                endpoint.disabledAt === null,
            )
            .map(({ organizationId, url }) => ({ organizationId, url })),
      ),
    },
    organization: {
      findUnique: vi.fn(
        async ({
          where,
          select,
        }: {
          where: { id: string };
          select: { members: { where: { role: { in: string[] } } } };
        }) => {
          const organization = organizations[where.id];
          if (!organization) return null;
          return {
            name: organization.name,
            members: organization.members
              .filter((member) =>
                select.members.where.role.in.includes(member.role),
              )
              .map((member) => ({ user: { email: member.email } })),
          };
        },
      ),
    },
    // Applies the unique triple in memory, as the database would.
    apiV1DeprecationNotice: {
      createMany: vi.fn(async ({ data }: { data: Notice[] }) => {
        const fresh = data.filter(
          (notice) =>
            !world.notices.some(
              (claimed) =>
                claimed.organizationId === notice.organizationId &&
                claimed.sunsetAt.getTime() === notice.sunsetAt.getTime() &&
                claimed.moment === notice.moment,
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

  const run = (now: string, dates = deprecation) =>
    sendApiV1DeprecationReminders(
      { now: new Date(now), deprecation: dates },
      db,
      mail,
    );

  return { world, db, mail, run };
}

function daysBefore(now: string, days: number) {
  return new Date(new Date(now).getTime() - days * DAY_MS);
}

describe("sendApiV1DeprecationReminders", () => {
  beforeEach(() => {
    vi.stubEnv("BASE_URL", "https://app.test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends nothing while the dates are unset", async () => {
    const now = "2027-03-01T09:00:00.000Z";
    const { world, db, mail } = fakeWorld([
      token({ lastV1CallAt: daysBefore(now, 1) }),
    ]);

    await expect(
      sendApiV1DeprecationReminders(
        { now: new Date(now), deprecation: null },
        db,
        mail,
      ),
    ).resolves.toEqual({ moment: null, organizations: [] });
    expect(world.sent).toEqual([]);
  });

  it("sends nothing before the deprecation starts", async () => {
    const now = "2027-01-11T09:00:00.000Z";
    const { world, run } = fakeWorld([
      token({ lastV1CallAt: daysBefore(now, 1) }),
    ]);

    await run(now);

    expect(world.sent).toEqual([]);
  });

  it("emails the owner and admin of an Organization that still calls v1, and no one else", async () => {
    const now = "2027-03-01T09:00:00.000Z";
    const { world, run } = fakeWorld([
      token({ lastV1CallAt: daysBefore(now, 2) }),
      // Revoked, expired, or silent for more than 90 days: no longer calling.
      token({
        organizationId: "org_globex",
        lastV1CallAt: daysBefore(now, 1),
        revokedAt: daysBefore(now, 1),
      }),
      token({
        organizationId: "org_globex",
        lastV1CallAt: daysBefore(now, 1),
        expiresAt: daysBefore(now, 1),
      }),
      token({
        organizationId: "org_globex",
        lastV1CallAt: daysBefore(now, 91),
      }),
      // A token that never called v1.
      token({ organizationId: "org_globex" }),
    ]);

    await run(now);

    expect(world.sent.map(({ to }) => to)).toEqual([
      "ada@acme.test",
      "grace@acme.test",
    ]);
    expect(world.notices).toEqual([
      {
        organizationId: "org_acme",
        sunsetAt: deprecation.sunsetAt,
        moment: "deprecation",
      },
    ]);
  });

  it("names each token with its last four characters and last v1 call, the date and the guide, and holds no secret", async () => {
    const now = "2027-03-01T09:00:00.000Z";
    const { world, run } = fakeWorld([
      token({ lastV1CallAt: new Date("2027-02-27T15:00:00.000Z") }),
      token({
        name: "Staging MCP",
        tokenLastFour: "z9y8",
        lastV1CallAt: new Date("2027-02-20T15:00:00.000Z"),
      }),
    ]);

    await run(now);

    const [email] = world.sent;
    expect(email?.subject).toBe("REST API v1 ends on January 12, 2028");
    const text = email?.text ?? "";
    expect(text).toContain(
      "CI deploy (••••a1b2), last v1 call on February 27, 2027",
    );
    expect(text).toContain(
      "Staging MCP (••••z9y8), last v1 call on February 20, 2027",
    );
    expect(text).toContain("January 12, 2028");
    expect(text).toContain(
      "https://www.faster-fixes.com/docs/api-reference/migrate-from-v1",
    );
    expect(text).toContain("https://app.test/developers/api-keys");
    expect(email?.body).not.toContain("secret-hash-never-sent");
    expect(text).not.toMatch(/stop these emails|unsubscribe/i);
  });

  it("emails an Organization with an enabled version 1 endpoint and no token calling v1, naming each endpoint by its URL", async () => {
    const now = "2027-03-01T09:00:00.000Z";
    const { world, run } = fakeWorld(
      [],
      [
        {
          organizationId: "org_globex",
          url: "https://hooks.globex.test/v1",
          payloadVersion: 1,
          disabledAt: null,
        },
        // Disabled, or in version 2: nothing to tell.
        {
          organizationId: "org_globex",
          url: "https://hooks.globex.test/disabled",
          payloadVersion: 1,
          disabledAt: daysBefore(now, 3),
        },
        {
          organizationId: "org_acme",
          url: "https://hooks.acme.test/v2",
          payloadVersion: 2,
          disabledAt: null,
        },
      ],
    );

    await run(now);

    expect(world.sent.map(({ to }) => to)).toEqual(["hank@globex.test"]);
    const text = world.sent[0]?.text ?? "";
    expect(text).toContain("https://hooks.globex.test/v1");
    expect(text).not.toContain("https://hooks.globex.test/disabled");
    expect(text).toContain("payload version 1");
    expect(text).not.toContain("Tokens that called v1");
  });

  it("names the tokens and the endpoints of an Organization in one email", async () => {
    const now = "2027-03-01T09:00:00.000Z";
    const { world, run } = fakeWorld(
      [token({ lastV1CallAt: daysBefore(now, 1) })],
      [
        {
          organizationId: "org_acme",
          url: "https://hooks.acme.test/v1",
          payloadVersion: 1,
          disabledAt: null,
        },
      ],
    );

    await run(now);

    expect(world.sent).toHaveLength(2);
    const text = world.sent[0]?.text ?? "";
    expect(text).toContain("CI deploy (••••a1b2)");
    expect(text).toContain("https://hooks.acme.test/v1");
  });

  it("sends each moment once across retries and runs", async () => {
    const now = "2027-03-01T09:00:00.000Z";
    const { world, run } = fakeWorld([
      token({ lastV1CallAt: daysBefore(now, 1) }),
    ]);

    await run(now);
    const retry = await run(now);
    await run("2027-03-02T09:00:00.000Z");

    expect(world.sent).toHaveLength(2);
    expect(retry.organizations).toEqual([
      { organizationId: "org_acme", sent: false, reason: "already_sent" },
    ]);
  });

  it("sends only the latest moment when earlier ones were missed", async () => {
    const now = "2027-10-20T09:00:00.000Z";
    const { world, run } = fakeWorld([
      token({ lastV1CallAt: daysBefore(now, 1) }),
    ]);

    const result = await run(now);

    expect(result.moment).toBe("three_months");
    expect(world.sent.map(({ subject }) => subject)).toEqual([
      "REST API v1 ends in 3 months",
      "REST API v1 ends in 3 months",
    ]);
    expect(world.notices.map(({ moment }) => moment)).toEqual(["three_months"]);
  });

  it("tells an Organization the day after its first v1 call", async () => {
    const { world, run } = fakeWorld([token()]);

    // The production day: no v1 call is recorded yet.
    await run("2027-01-12T09:00:00.000Z");
    expect(world.sent).toEqual([]);

    world.tokens = [
      token({ lastV1CallAt: new Date("2027-01-12T14:00:00.000Z") }),
    ];
    await run("2027-01-13T09:00:00.000Z");

    expect(world.sent.map(({ subject }) => subject)).toEqual([
      "REST API v1 ends on January 12, 2028",
      "REST API v1 ends on January 12, 2028",
    ]);
  });

  it("stops reminding an Organization that moved, and resumes when a token calls v1 again", async () => {
    const { world, run } = fakeWorld([
      token({ lastV1CallAt: new Date("2027-02-01T10:00:00.000Z") }),
    ]);

    await run("2027-02-02T09:00:00.000Z");
    expect(world.sent).toHaveLength(2);

    // More than 90 days without a v1 call when the 6-month moment passes.
    await run("2027-07-12T09:00:00.000Z");
    expect(world.sent).toHaveLength(2);

    world.tokens = [
      token({ lastV1CallAt: new Date("2027-12-13T10:00:00.000Z") }),
    ];
    await run("2027-12-14T09:00:00.000Z");

    expect(world.sent.slice(2).map(({ subject }) => subject)).toEqual([
      "REST API v1 ends in 1 month",
      "REST API v1 ends in 1 month",
    ]);
  });

  it("announces a postponed Sunset again", async () => {
    const now = "2027-10-20T09:00:00.000Z";
    const { world, run } = fakeWorld([
      token({ lastV1CallAt: daysBefore(now, 1) }),
    ]);
    await run(now);

    const postponed = {
      ...deprecation,
      sunsetAt: new Date("2028-04-12T00:00:00.000Z"),
    };
    await run("2027-10-21T09:00:00.000Z", postponed);

    expect(world.sent[2]?.text).toContain("April 12, 2028");
    expect(world.sent.slice(2).map(({ subject }) => subject)).toEqual([
      "REST API v1 ends in 6 months",
      "REST API v1 ends in 6 months",
    ]);
  });

  it("sends nothing from Sunset on", async () => {
    const now = "2028-01-12T09:00:00.000Z";
    const { world, run } = fakeWorld([
      token({ lastV1CallAt: daysBefore(now, 1) }),
    ]);

    await run(now);

    expect(world.sent).toEqual([]);
  });

  it("keeps the moment unclaimed for an Organization with no owner or admin to tell", async () => {
    const now = "2027-03-01T09:00:00.000Z";
    const { world, run } = fakeWorld([
      token({
        organizationId: "org_initech",
        lastV1CallAt: daysBefore(now, 1),
      }),
    ]);

    const result = await run(now);

    expect(result.organizations).toEqual([
      { organizationId: "org_initech", sent: false, reason: "no_recipient" },
    ]);
    expect(world.notices).toEqual([]);
  });
});
