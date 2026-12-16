import { ForbiddenError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { listAgentTokens } from "./list-agent-tokens";

type FakeDb = NonNullable<Parameters<typeof listAgentTokens>[1]>;

const now = new Date("2026-12-14T12:00:00Z");

function tokenRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "token_1",
    name: "Claude Code",
    tokenLastFour: "ab12",
    scopes: ["feedbacks:read", "feedbacks:write"],
    isActive: true,
    lastUsedAt: new Date("2026-12-13T09:00:00Z"),
    lastV1CallAt: new Date("2026-12-12T09:00:00Z"),
    expiresAt: null,
    createdAt: new Date("2026-12-01T09:00:00Z"),
    revokedAt: null,
    createdBy: { user: { name: "Ada Lovelace" } },
    coversAllProjects: true,
    projects: [] as { project: { id: string; name: string } }[],
    ...overrides,
  };
}

function fakeDb(
  membership: { id: string } | null,
  tokens: ReturnType<typeof tokenRow>[] = [tokenRow()],
) {
  return {
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    agentToken: { findMany: vi.fn().mockResolvedValue(tokens) },
  } as unknown as FakeDb;
}

const input = { organizationId: "org_1", userId: "user_1" };

describe("listAgentTokens", () => {
  it("refuses a caller who is not a member of the organization", async () => {
    await expect(listAgentTokens(input, fakeDb(null), now)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
  });

  it("lists the tokens for a plain member, without requiring a role", async () => {
    const db = fakeDb({ id: "member_1" });

    await listAgentTokens(input, db, now);

    expect(db.member.findFirst).toHaveBeenCalledWith({
      where: { organizationId: "org_1", userId: "user_1" },
    });
  });

  it("shows the name, last four characters, scopes, coverage, creator, last use, last v1 call, expiry and state", async () => {
    const tokens = await listAgentTokens(
      input,
      fakeDb({ id: "member_1" }, [
        tokenRow({ expiresAt: new Date("2027-01-13T12:00:00Z") }),
      ]),
      now,
    );

    expect(tokens).toEqual([
      {
        id: "token_1",
        name: "Claude Code",
        tokenLastFour: "ab12",
        scopes: ["feedbacks:read", "feedbacks:write"],
        creatorName: "Ada Lovelace",
        coverage: { kind: "all" },
        lastUsedAt: new Date("2026-12-13T09:00:00Z"),
        lastV1CallAt: new Date("2026-12-12T09:00:00Z"),
        expiresAt: new Date("2027-01-13T12:00:00Z"),
        createdAt: new Date("2026-12-01T09:00:00Z"),
        revokedAt: null,
        state: "active",
        stillCallsV1: true,
      },
    ]);
  });

  it("has no creator for a token issued before it was recorded or whose creator left", async () => {
    const [token] = await listAgentTokens(
      input,
      fakeDb({ id: "member_1" }, [tokenRow({ createdBy: null })]),
      now,
    );

    expect(token?.creatorName).toBeNull();
  });

  it("tells active, expired and revoked tokens apart", async () => {
    const tokens = await listAgentTokens(
      input,
      fakeDb({ id: "member_1" }, [
        tokenRow({ id: "active" }),
        tokenRow({
          id: "expired",
          expiresAt: new Date("2026-12-14T11:00:00Z"),
        }),
        tokenRow({
          id: "revoked",
          isActive: false,
          revokedAt: new Date("2026-12-10T09:00:00Z"),
        }),
      ]),
      now,
    );

    expect(tokens.map(({ id, state }) => [id, state])).toEqual([
      ["active", "active"],
      ["expired", "expired"],
      ["revoked", "revoked"],
    ]);
  });

  it("tells the tokens that still call v1 from those that moved or stopped", async () => {
    const tokens = await listAgentTokens(
      input,
      fakeDb({ id: "member_1" }, [
        tokenRow({ id: "recent" }),
        tokenRow({ id: "never", lastV1CallAt: null }),
        tokenRow({
          id: "long-ago",
          lastV1CallAt: new Date("2026-09-01T09:00:00Z"),
        }),
        tokenRow({
          id: "revoked",
          isActive: false,
          revokedAt: new Date("2026-12-13T09:00:00Z"),
        }),
      ]),
      now,
    );

    expect(tokens.map(({ id, stillCallsV1 }) => [id, stillCallsV1])).toEqual([
      ["recent", true],
      ["never", false],
      ["long-ago", false],
      ["revoked", false],
    ]);
  });

  it("shows the Projects of a chosen list", async () => {
    const [token] = await listAgentTokens(
      input,
      fakeDb({ id: "member_1" }, [
        tokenRow({
          coversAllProjects: false,
          projects: [{ project: { id: "project_1", name: "Acme" } }],
        }),
      ]),
      now,
    );

    expect(token?.coverage).toEqual({
      kind: "projects",
      projects: [{ id: "project_1", name: "Acme" }],
    });
  });

  it("flags a chosen list left empty once its Projects were deleted, without widening it", async () => {
    // Deleting a Project cascades to its join rows and leaves the flag alone.
    const [token] = await listAgentTokens(
      input,
      fakeDb({ id: "member_1" }, [
        tokenRow({ coversAllProjects: false, projects: [] }),
      ]),
      now,
    );

    expect(token?.coverage).toEqual({ kind: "none" });
  });
});
