import type { prisma } from "@workspace/db";
import { describe, expect, it } from "vitest";

import { getMcpConsentRequest } from "./get-mcp-consent-request";

const CLIENT_ID = "https://claude.ai/oauth/claude-code-client-metadata";
const ALL_SCOPES = [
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

const TOMORROW = new Date(Date.now() + 86_400_000);
const YESTERDAY = new Date(Date.now() - 86_400_000);

type RefreshToken = { revoked: Date | null; expiresAt: Date };

function fakeDb({
  client = { name: "Claude Code" } as { name: string | null } | null,
  memberships = [{ role: "owner", organization: { id: "o1", name: "Acme" } }],
  consent = null as { scopes: string[] } | null,
  refreshTokens = [] as RefreshToken[],
  /** The Organization the stored connection is bound to. */
  connectedOrganizationId = "o1",
} = {}) {
  return {
    oauthClient: { findUnique: async () => client },
    member: { findMany: async () => memberships },
    oauthConsent: {
      findUnique: async ({
        where,
      }: {
        where: { userId_clientId_referenceId: { referenceId: string } };
      }) =>
        where.userId_clientId_referenceId.referenceId ===
        connectedOrganizationId
          ? consent
          : null,
    },
    oauthRefreshToken: {
      findMany: async ({ where }: { where: { referenceId: string } }) =>
        where.referenceId === connectedOrganizationId ? refreshTokens : [],
    },
  } as unknown as typeof prisma;
}

/** The ids of the offered groups, and of those checked when the page opens. */
async function readGroups(db: typeof prisma) {
  const result = await getMcpConsentRequest(request, db);
  return result.kind === "ready"
    ? {
        offered: result.groups.map((group) => group.id),
        current: result.currentGroupIds,
      }
    : { offered: [], current: result.kind };
}

const request = {
  userId: "u1",
  clientId: CLIENT_ID,
  requestedScopes: ALL_SCOPES,
  pickedOrganizationId: null,
};

const ACME_AND_GLOBEX = [
  { role: "owner", organization: { id: "o1", name: "Acme" } },
  { role: "member", organization: { id: "o2", name: "Globex" } },
];

describe("getMcpConsentRequest", () => {
  it("names the client, its domain and the Organization, and offers an owner every group", async () => {
    const result = await getMcpConsentRequest(request, fakeDb());

    expect(result).toMatchObject({
      kind: "ready",
      clientName: "Claude Code",
      clientDomain: "claude.ai",
      organizationName: "Acme",
    });
    expect(
      result.kind === "ready" && result.groups.map((group) => group.id),
    ).toEqual(["read", "triage", "reply", "manage"]);
  });

  it("does not offer a member the group that manages Projects and Reviewers", async () => {
    const result = await getMcpConsentRequest(
      request,
      fakeDb({
        memberships: [
          { role: "member", organization: { id: "o1", name: "Acme" } },
        ],
      }),
    );

    expect(
      result.kind === "ready" && result.groups.map((group) => group.id),
    ).toEqual(["read", "triage", "reply"]);
  });

  it("stops a User of no Organization", async () => {
    const result = await getMcpConsentRequest(
      request,
      fakeDb({ memberships: [] }),
    );

    expect(result.kind).toBe("no-organization");
  });

  it.each([
    ["nothing", null],
    ["an Organization they do not belong to", "o3"],
  ])(
    "sends a Member of several back to the picker when %s was picked",
    async (_case, pickedOrganizationId) => {
      const result = await getMcpConsentRequest(
        { ...request, pickedOrganizationId },
        fakeDb({ memberships: ACME_AND_GLOBEX }),
      );

      expect(result.kind).toBe("no-choice");
    },
  );

  it("names the Organization picked, with its Role, and lets a Member of several change it", async () => {
    const result = await getMcpConsentRequest(
      { ...request, pickedOrganizationId: "o2" },
      fakeDb({ memberships: ACME_AND_GLOBEX }),
    );

    expect(result).toMatchObject({
      kind: "ready",
      organizationName: "Globex",
      canChangeOrganization: true,
    });
    expect(
      result.kind === "ready" && result.groups.map((group) => group.id),
    ).toEqual(["read", "triage", "reply"]);
  });

  it("offers no change to a Member of one Organization", async () => {
    const result = await getMcpConsentRequest(request, fakeDb());

    expect(result).toMatchObject({ canChangeOrganization: false });
  });

  it("stops on a client that is not registered", async () => {
    const result = await getMcpConsentRequest(
      request,
      fakeDb({ client: null }),
    );

    expect(result.kind).toBe("unknown-client");
  });

  it("is a first connection when the client has never connected", async () => {
    expect(await readGroups(fakeDb())).toEqual({
      offered: ["read", "triage", "reply", "manage"],
      current: null,
    });
  });

  it("names the groups of the live connection, for the Organization the page names", async () => {
    expect(
      await readGroups(
        fakeDb({
          consent: {
            scopes: [
              "feedbacks:read",
              "comments:read",
              "projects:read",
              "reviewers:read",
              "projects:write",
              "reviewers:write",
              "offline_access",
            ],
          },
          refreshTokens: [
            { revoked: YESTERDAY, expiresAt: TOMORROW },
            { revoked: null, expiresAt: TOMORROW },
          ],
        }),
      ),
    ).toMatchObject({ current: ["read", "manage"] });
  });

  it("ignores a connection of the same client to another Organization", async () => {
    const result = await readGroups(
      fakeDb({
        consent: { scopes: ["feedbacks:read"] },
        refreshTokens: [{ revoked: null, expiresAt: TOMORROW }],
        connectedOrganizationId: "o2",
      }),
    );

    expect(result.current).toBeNull();
  });

  it("narrows the live connection's groups by the Role", async () => {
    const result = await readGroups(
      fakeDb({
        memberships: [
          { role: "member", organization: { id: "o1", name: "Acme" } },
        ],
        consent: { scopes: ALL_SCOPES },
        refreshTokens: [{ revoked: null, expiresAt: TOMORROW }],
      }),
    );

    expect(result.current).toEqual(["read", "triage", "reply"]);
  });

  it.each([
    ["no refresh token", []],
    [
      "only revoked refresh tokens",
      [{ revoked: YESTERDAY, expiresAt: TOMORROW }],
    ],
    ["only expired refresh tokens", [{ revoked: null, expiresAt: YESTERDAY }]],
  ])(
    "is a first connection again when the connection has %s",
    async (_case, refreshTokens: RefreshToken[]) => {
      const result = await readGroups(
        fakeDb({ consent: { scopes: ["feedbacks:read"] }, refreshTokens }),
      );

      expect(result.current).toBeNull();
    },
  );
});
