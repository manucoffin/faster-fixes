import { ForbiddenError } from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import { listMcpConnections } from "./list-mcp-connections";

type FakeDb = NonNullable<Parameters<typeof listMcpConnections>[1]>;

const now = new Date("2026-12-17T12:00:00Z");
const CLAUDE_CODE = "https://claude.ai/oauth/claude-code-client-metadata";
const VS_CODE = "https://vscode.dev/oauth/client-metadata.json";
const EVERY_SCOPE = [
  "feedbacks:read",
  "comments:read",
  "projects:read",
  "reviewers:read",
  "feedbacks:write",
  "comments:write",
  "comments:reply",
  "projects:write",
  "reviewers:write",
  "offline_access",
];

type Consent = {
  id: string;
  userId: string;
  clientId: string;
  referenceId: string;
  scopes: string[];
  createdAt: Date;
  lastUsedAt: Date | null;
  client: { name: string | null };
  user: { name: string };
};

type RefreshToken = {
  userId: string;
  clientId: string;
  referenceId: string;
  revoked: Date | null;
  expiresAt: Date;
};

function consent(overrides: Partial<Consent> = {}): Consent {
  return {
    id: "consent_alex",
    userId: "alex",
    clientId: CLAUDE_CODE,
    referenceId: "acme",
    scopes: EVERY_SCOPE,
    createdAt: new Date("2026-12-01T09:00:00Z"),
    lastUsedAt: new Date("2026-12-16T09:00:00Z"),
    client: { name: "Claude Code" },
    user: { name: "Alex Martin" },
    ...overrides,
  };
}

function liveToken(overrides: Partial<RefreshToken> = {}): RefreshToken {
  return {
    userId: "alex",
    clientId: CLAUDE_CODE,
    referenceId: "acme",
    revoked: null,
    expiresAt: new Date("2027-01-10T09:00:00Z"),
    ...overrides,
  };
}

type Where = { referenceId: string; userId?: string };
const matches = (row: Where, where: Where) =>
  row.referenceId === where.referenceId &&
  (where.userId === undefined || row.userId === where.userId);

/** Answers the reads of the service from rows, as Prisma would filter them. */
function fakeDb({
  members = [
    { userId: "alex", organizationId: "acme", role: "member" },
    { userId: "sam", organizationId: "acme", role: "owner" },
  ],
  consents = [consent()],
  refreshTokens = [liveToken()],
}: {
  members?: { userId: string; organizationId: string; role: string }[];
  consents?: Consent[];
  refreshTokens?: RefreshToken[];
} = {}) {
  return {
    member: {
      findFirst: async ({
        where,
      }: {
        where: { organizationId: string; userId: string };
      }) =>
        members.find(
          (member) =>
            member.organizationId === where.organizationId &&
            member.userId === where.userId,
        ) ?? null,
      findMany: async ({ where }: { where: { organizationId: string } }) =>
        members.filter(
          (member) => member.organizationId === where.organizationId,
        ),
    },
    oauthConsent: {
      findMany: async ({ where }: { where: Where }) =>
        consents
          .filter((row) => matches(row, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    },
    oauthRefreshToken: {
      findMany: async ({ where }: { where: Where }) =>
        refreshTokens.filter((row) => matches(row, where)),
    },
  } as unknown as FakeDb;
}

const list = (userId: string, db: FakeDb, organizationId = "acme") =>
  listMcpConnections({ organizationId, userId }, db, now);

describe("listMcpConnections", () => {
  it("refuses a caller who is not a Member of the Organization", async () => {
    await expect(list("stranger", fakeDb())).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
  });

  it("shows the client, the groups narrowed by the Role, the last use and the first connection", async () => {
    expect(await list("alex", fakeDb())).toEqual([
      {
        id: "consent_alex",
        clientName: "Claude Code",
        memberName: "Alex Martin",
        isOwn: true,
        groups: [
          {
            id: "read",
            label: "Read Feedback, Comments, Projects and Reviewers",
          },
          { id: "triage", label: "Triage Feedback and write Internal notes" },
          { id: "reply", label: "Reply to Reviewers" },
        ],
        lastUsedAt: new Date("2026-12-16T09:00:00Z"),
        connectedAt: new Date("2026-12-01T09:00:00Z"),
      },
    ]);
  });

  it("names a client with no name by its client id", async () => {
    const [connection] = await list(
      "alex",
      fakeDb({ consents: [consent({ client: { name: null } })] }),
    );

    expect(connection?.clientName).toBe(CLAUDE_CODE);
  });

  it("lists a connection once, however many machines refresh it", async () => {
    const db = fakeDb({
      refreshTokens: [liveToken(), liveToken(), liveToken()],
    });

    expect(await list("alex", db)).toHaveLength(1);
  });

  it("lists only live connections", async () => {
    const db = fakeDb({
      consents: [
        consent({ id: "live" }),
        consent({ id: "expired", clientId: VS_CODE }),
        consent({ id: "revoked", userId: "sam", user: { name: "Sam Lee" } }),
        consent({ id: "no-token", userId: "sam", clientId: VS_CODE }),
      ],
      refreshTokens: [
        liveToken(),
        liveToken({
          clientId: VS_CODE,
          expiresAt: new Date("2026-12-17T11:00:00Z"),
        }),
        liveToken({ userId: "sam", revoked: new Date("2026-12-16T09:00:00Z") }),
      ],
    });

    expect((await list("sam", db)).map(({ id }) => id)).toEqual(["live"]);
  });

  it("leaves out the connection of a Member who left", async () => {
    const db = fakeDb({
      members: [{ userId: "sam", organizationId: "acme", role: "owner" }],
    });

    expect(await list("sam", db)).toEqual([]);
  });

  it("shows a member their own connections only", async () => {
    const db = fakeDb({
      consents: [
        consent(),
        consent({ id: "consent_sam", userId: "sam", user: { name: "Sam" } }),
      ],
      refreshTokens: [liveToken(), liveToken({ userId: "sam" })],
    });

    expect((await list("alex", db)).map(({ id }) => id)).toEqual([
      "consent_alex",
    ]);
  });

  it("shows an owner or admin every connection of the Organization, their own first", async () => {
    for (const role of ["owner", "admin"]) {
      const db = fakeDb({
        members: [
          { userId: "alex", organizationId: "acme", role: "member" },
          { userId: "sam", organizationId: "acme", role },
        ],
        consents: [
          consent({ createdAt: new Date("2026-12-10T09:00:00Z") }),
          consent({ id: "consent_sam", userId: "sam", user: { name: "Sam" } }),
        ],
        refreshTokens: [liveToken(), liveToken({ userId: "sam" })],
      });

      const connections = await list("sam", db);

      expect(
        connections.map(({ id, isOwn, memberName }) => [id, isOwn, memberName]),
      ).toEqual([
        ["consent_sam", true, "Sam"],
        ["consent_alex", false, "Alex Martin"],
      ]);
    }
  });

  it("shows the manage group to an owner and narrows it away for a member", async () => {
    const db = fakeDb({
      consents: [
        consent(),
        consent({ id: "consent_sam", userId: "sam", user: { name: "Sam" } }),
      ],
      refreshTokens: [liveToken(), liveToken({ userId: "sam" })],
    });

    const groupsById = Object.fromEntries(
      (await list("sam", db)).map(({ id, groups }) => [
        id,
        groups.map((group) => group.id),
      ]),
    );

    expect(groupsById).toEqual({
      consent_sam: ["read", "triage", "reply", "manage"],
      consent_alex: ["read", "triage", "reply"],
    });
  });

  it("lists nothing of another Organization", async () => {
    const db = fakeDb({
      members: [
        { userId: "sam", organizationId: "acme", role: "owner" },
        { userId: "sam", organizationId: "globex", role: "owner" },
        { userId: "alex", organizationId: "globex", role: "member" },
      ],
      consents: [consent({ referenceId: "globex" })],
      refreshTokens: [liveToken({ referenceId: "globex" })],
    });

    expect(await list("sam", db)).toEqual([]);
    expect(await list("sam", db, "globex")).toHaveLength(1);
  });
});
