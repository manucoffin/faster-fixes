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

function fakeDb({
  client = { name: "Claude Code" } as { name: string | null } | null,
  memberships = [{ role: "owner", organization: { id: "o1", name: "Acme" } }],
} = {}) {
  return {
    oauthClient: { findUnique: async () => client },
    member: { findMany: async () => memberships },
  } as unknown as typeof prisma;
}

const request = {
  userId: "u1",
  clientId: CLIENT_ID,
  requestedScopes: ALL_SCOPES,
};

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

  it.each([
    ["no Organization", [], "no-organization"],
    [
      "several Organizations",
      [
        { role: "owner", organization: { id: "o1", name: "Acme" } },
        { role: "admin", organization: { id: "o2", name: "Globex" } },
      ],
      "several-organizations",
    ],
  ])("stops a User of %s", async (_case, memberships, kind) => {
    const result = await getMcpConsentRequest(request, fakeDb({ memberships }));

    expect(result.kind).toBe(kind);
  });

  it("stops on a client that is not registered", async () => {
    const result = await getMcpConsentRequest(
      request,
      fakeDb({ client: null }),
    );

    expect(result.kind).toBe("unknown-client");
  });
});
