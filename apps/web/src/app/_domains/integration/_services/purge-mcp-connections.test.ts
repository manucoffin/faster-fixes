import { describe, expect, it } from "vitest";

import { purgeMcpConnections } from "./purge-mcp-connections";

type FakePrisma = NonNullable<
  NonNullable<Parameters<typeof purgeMcpConnections>[0]>["prisma"]
>;

const NOW = new Date("2026-12-17T12:00:00.000Z");
const CLAUDE_CODE = "https://claude.ai/oauth/claude-code-client-metadata";
const DAY_MS = 24 * 60 * 60 * 1000;

const ago = (ms: number) => new Date(NOW.getTime() - ms);
const inFuture = (ms: number) => new Date(NOW.getTime() + ms);

type Consent = {
  id: string;
  userId: string | null;
  clientId: string;
  referenceId: string | null;
  createdAt: Date;
};
type RefreshToken = {
  id: string;
  userId: string;
  clientId: string;
  referenceId: string | null;
  revoked: Date | null;
  expiresAt: Date;
};

type Where = Record<string, unknown>;

function matches(row: Record<string, unknown>, where: Where) {
  return Object.entries(where).every(([key, value]) => {
    if (value && typeof value === "object" && "in" in value) {
      return (value.in as unknown[]).includes(row[key]);
    }
    return row[key] === value;
  });
}

/**
 * Alex and Sam are Members of Acme, Alex of Globex too. The fake applies
 * `deleteMany` to its rows, so a second run sees what the first left.
 */
function fakePrisma({
  consents,
  refreshTokens,
  organizations = ["acme", "globex"],
  members = [
    { userId: "alex", organizationId: "acme" },
    { userId: "sam", organizationId: "acme" },
    { userId: "alex", organizationId: "globex" },
  ],
}: {
  consents: Consent[];
  refreshTokens: RefreshToken[];
  organizations?: string[];
  members?: { userId: string; organizationId: string }[];
}) {
  const state = { consents: [...consents], refreshTokens: [...refreshTokens] };
  const transactions: number[] = [];

  const deleteFrom =
    <K extends keyof typeof state>(table: K) =>
    async ({ where }: { where: Where }) => {
      const before = state[table].length;
      state[table] = state[table].filter(
        (row) => !matches(row, where),
      ) as (typeof state)[K];
      return { count: before - state[table].length };
    };

  const prisma = {
    oauthConsent: {
      findMany: async () => state.consents.map((row) => ({ ...row })),
      deleteMany: deleteFrom("consents"),
    },
    oauthRefreshToken: {
      findMany: async () => state.refreshTokens.map((row) => ({ ...row })),
      deleteMany: deleteFrom("refreshTokens"),
    },
    organization: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        organizations
          .filter((id) => where.id.in.includes(id))
          .map((id) => ({ id })),
    },
    member: {
      findMany: async ({
        where,
      }: {
        where: { organizationId: { in: string[] } };
      }) =>
        members.filter((member) =>
          where.organizationId.in.includes(member.organizationId),
        ),
    },
    $transaction: async (operations: Promise<unknown>[]) => {
      transactions.push(operations.length);
      return Promise.all(operations);
    },
  } as unknown as FakePrisma;

  return {
    prisma,
    consentIds: () => state.consents.map(({ id }) => id),
    refreshTokenIds: () => state.refreshTokens.map(({ id }) => id),
    transactions,
  };
}

const consent = (id: string, fields: Partial<Consent> = {}): Consent => ({
  id,
  userId: "alex",
  clientId: CLAUDE_CODE,
  referenceId: "acme",
  createdAt: ago(10 * DAY_MS),
  ...fields,
});

const refreshToken = (
  id: string,
  fields: Partial<RefreshToken> = {},
): RefreshToken => ({
  id,
  userId: "alex",
  clientId: CLAUDE_CODE,
  referenceId: "acme",
  revoked: null,
  expiresAt: inFuture(20 * DAY_MS),
  ...fields,
});

const purge = (fake: ReturnType<typeof fakePrisma>) =>
  purgeMcpConnections({ prisma: fake.prisma, now: () => NOW });

describe("purgeMcpConnections", () => {
  it("keeps a live MCP connection", async () => {
    const fake = fakePrisma({
      consents: [consent("consent_alex")],
      refreshTokens: [refreshToken("token_alex")],
    });

    await expect(purge(fake)).resolves.toEqual({
      deletedMcpConnections: 0,
      deletedExpiredRefreshTokens: 0,
    });
    expect(fake.consentIds()).toEqual(["consent_alex"]);
    expect(fake.refreshTokenIds()).toEqual(["token_alex"]);
  });

  it("deletes a connection with no live refresh token, with its refresh tokens, in one transaction", async () => {
    const fake = fakePrisma({
      consents: [consent("consent_alex")],
      refreshTokens: [
        refreshToken("token_revoked", { revoked: ago(DAY_MS) }),
        refreshToken("token_expired", { expiresAt: ago(DAY_MS) }),
      ],
    });

    await expect(purge(fake)).resolves.toEqual({
      deletedMcpConnections: 1,
      deletedExpiredRefreshTokens: 0,
    });
    expect(fake.consentIds()).toEqual([]);
    expect(fake.refreshTokenIds()).toEqual([]);
    expect(fake.transactions).toEqual([2]);
  });

  it("deletes a connection whose membership is gone, though its refresh token is live", async () => {
    const fake = fakePrisma({
      consents: [
        consent("consent_alex"),
        consent("consent_sam", { userId: "sam" }),
      ],
      refreshTokens: [
        refreshToken("token_alex"),
        refreshToken("token_sam", { userId: "sam" }),
      ],
      members: [{ userId: "sam", organizationId: "acme" }],
    });

    await purge(fake);

    expect(fake.consentIds()).toEqual(["consent_sam"]);
    expect(fake.refreshTokenIds()).toEqual(["token_sam"]);
  });

  it("deletes a connection whose Organization is deleted, and keeps the Member's in another", async () => {
    const fake = fakePrisma({
      consents: [
        consent("consent_acme"),
        consent("consent_globex", { referenceId: "globex" }),
      ],
      refreshTokens: [
        refreshToken("token_acme"),
        refreshToken("token_globex", { referenceId: "globex" }),
      ],
      organizations: ["globex"],
      members: [{ userId: "alex", organizationId: "globex" }],
    });

    await purge(fake);

    expect(fake.consentIds()).toEqual(["consent_globex"]);
    expect(fake.refreshTokenIds()).toEqual(["token_globex"]);
  });

  it("keeps a consent given less than an hour ago that has no token yet", async () => {
    const fake = fakePrisma({
      consents: [consent("consent_alex", { createdAt: ago(59 * 60 * 1000) })],
      refreshTokens: [],
    });

    await purge(fake);

    expect(fake.consentIds()).toEqual(["consent_alex"]);
  });

  it("deletes a consent given more than an hour ago that never got a token", async () => {
    const fake = fakePrisma({
      consents: [consent("consent_alex", { createdAt: ago(61 * 60 * 1000) })],
      refreshTokens: [],
    });

    await purge(fake);

    expect(fake.consentIds()).toEqual([]);
  });

  it("deletes the expired refresh tokens of a live connection, which keeps working", async () => {
    const fake = fakePrisma({
      consents: [consent("consent_alex")],
      refreshTokens: [
        refreshToken("token_old", { expiresAt: ago(DAY_MS) }),
        refreshToken("token_current"),
      ],
    });

    await expect(purge(fake)).resolves.toEqual({
      deletedMcpConnections: 0,
      deletedExpiredRefreshTokens: 1,
    });
    expect(fake.consentIds()).toEqual(["consent_alex"]);
    expect(fake.refreshTokenIds()).toEqual(["token_current"]);
  });

  it("changes nothing more when run twice", async () => {
    const fake = fakePrisma({
      consents: [
        consent("consent_live"),
        consent("consent_over", { userId: "sam" }),
      ],
      refreshTokens: [
        refreshToken("token_live"),
        refreshToken("token_old", { expiresAt: ago(DAY_MS) }),
        refreshToken("token_sam", { userId: "sam", revoked: ago(DAY_MS) }),
      ],
    });

    await purge(fake);
    const consentsAfterFirstRun = fake.consentIds();
    const tokensAfterFirstRun = fake.refreshTokenIds();

    await expect(purge(fake)).resolves.toEqual({
      deletedMcpConnections: 0,
      deletedExpiredRefreshTokens: 0,
    });
    expect(fake.consentIds()).toEqual(consentsAfterFirstRun);
    expect(fake.refreshTokenIds()).toEqual(tokensAfterFirstRun);
    expect(consentsAfterFirstRun).toEqual(["consent_live"]);
    expect(tokensAfterFirstRun).toEqual(["token_live"]);
  });
});
