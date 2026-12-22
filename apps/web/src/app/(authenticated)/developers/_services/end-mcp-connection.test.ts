import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { endMcpConnection } from "./end-mcp-connection";

type FakeDb = NonNullable<Parameters<typeof endMcpConnection>[1]>;

const CLAUDE_CODE = "https://claude.ai/oauth/claude-code-client-metadata";

/** Alex is a `member` of Acme, Sam its `owner` or `admin`. */
function fakeDb({
  role = "owner",
  consents = [
    {
      id: "consent_alex",
      userId: "alex",
      clientId: CLAUDE_CODE,
      referenceId: "acme",
    },
  ],
}: {
  role?: string;
  consents?: {
    id: string;
    userId: string;
    clientId: string;
    referenceId: string;
  }[];
} = {}) {
  const members = [
    { userId: "alex", organizationId: "acme", role: "member" },
    { userId: "sam", organizationId: "acme", role },
    { userId: "sam", organizationId: "globex", role: "owner" },
  ];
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
    },
    oauthConsent: {
      findFirst: async ({
        where,
      }: {
        where: { id: string; referenceId: string };
      }) =>
        consents.find(
          (row) => row.id === where.id && row.referenceId === where.referenceId,
        ) ?? null,
    },
  } as unknown as FakeDb;
}

function fakeStore() {
  return { endConnection: vi.fn().mockResolvedValue(undefined) };
}

const end = (
  userId: string,
  db: FakeDb,
  store = fakeStore(),
  organizationId = "acme",
) =>
  endMcpConnection(
    { organizationId, connectionId: "consent_alex", userId },
    db,
    store,
  );

describe("endMcpConnection", () => {
  it("lets a member end their own connection, for that Member, client and Organization", async () => {
    const store = fakeStore();

    await expect(end("alex", fakeDb(), store)).resolves.toEqual({
      id: "consent_alex",
    });
    expect(store.endConnection).toHaveBeenCalledWith({
      userId: "alex",
      clientId: CLAUDE_CODE,
      organizationId: "acme",
    });
  });

  it("lets an owner or admin end another Member's connection", async () => {
    for (const role of ["owner", "admin"]) {
      const store = fakeStore();

      await end("sam", fakeDb({ role }), store);

      expect(store.endConnection).toHaveBeenCalledWith({
        userId: "alex",
        clientId: CLAUDE_CODE,
        organizationId: "acme",
      });
    }
  });

  it("refuses a member ending another Member's connection", async () => {
    const store = fakeStore();
    const db = fakeDb({
      role: "member",
      consents: [
        {
          id: "consent_alex",
          userId: "alex",
          clientId: CLAUDE_CODE,
          referenceId: "acme",
        },
      ],
    });

    await expect(end("sam", db, store)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(store.endConnection).not.toHaveBeenCalled();
  });

  it("refuses a caller who is not a Member of the Organization", async () => {
    const store = fakeStore();

    await expect(end("stranger", fakeDb(), store)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(store.endConnection).not.toHaveBeenCalled();
  });

  it("does not find a connection of another Organization, even for its owner elsewhere", async () => {
    const store = fakeStore();

    await expect(end("sam", fakeDb(), store, "globex")).rejects.toThrow(
      new NotFoundError("MCP connection not found."),
    );
    expect(store.endConnection).not.toHaveBeenCalled();
  });
});
