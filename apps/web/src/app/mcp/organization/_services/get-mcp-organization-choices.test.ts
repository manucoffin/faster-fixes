import type { prisma } from "@workspace/db";
import { describe, expect, it } from "vitest";

import { getMcpOrganizationChoices } from "./get-mcp-organization-choices";

const ACME_AND_GLOBEX = [
  { role: "owner", organization: { id: "o1", name: "Acme" } },
  { role: "member", organization: { id: "o2", name: "Globex" } },
];

function fakeDb(
  memberships = ACME_AND_GLOBEX,
  client: { name: string | null } | null = { name: "Claude Code" },
) {
  return {
    oauthClient: { findUnique: async () => client },
    member: { findMany: async () => memberships },
  } as unknown as typeof prisma;
}

const choice = {
  userId: "u1",
  clientId: "https://claude.ai/oauth/claude-code-client-metadata",
  pickedOrganizationId: null,
  activeOrganizationId: null,
};

describe("getMcpOrganizationChoices", () => {
  it("names the client and lists the Member's Organizations with their Role", async () => {
    expect(await getMcpOrganizationChoices(choice, fakeDb())).toMatchObject({
      kind: "ready",
      clientName: "Claude Code",
      organizations: [
        { id: "o1", name: "Acme", role: "owner" },
        { id: "o2", name: "Globex", role: "member" },
      ],
    });
  });

  it("preselects the dashboard's active Organization", async () => {
    const result = await getMcpOrganizationChoices(
      { ...choice, activeOrganizationId: "o2" },
      fakeDb(),
    );

    expect(result).toMatchObject({ preselectedId: "o2" });
  });

  it("preselects the Organization already picked for the flow, over the active one", async () => {
    const result = await getMcpOrganizationChoices(
      { ...choice, pickedOrganizationId: "o1", activeOrganizationId: "o2" },
      fakeDb(),
    );

    expect(result).toMatchObject({ preselectedId: "o1" });
  });

  it("preselects the first when neither is one of the Member's", async () => {
    const result = await getMcpOrganizationChoices(
      { ...choice, pickedOrganizationId: "o9", activeOrganizationId: "o8" },
      fakeDb(),
    );

    expect(result).toMatchObject({ preselectedId: "o1" });
  });

  it("stops a User of no Organization", async () => {
    const result = await getMcpOrganizationChoices(choice, fakeDb([]));

    expect(result.kind).toBe("no-organization");
  });

  it("stops on a client that is not registered", async () => {
    const result = await getMcpOrganizationChoices(
      choice,
      fakeDb(ACME_AND_GLOBEX, null),
    );

    expect(result.kind).toBe("unknown-client");
  });
});
