import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { updateAgentToken } from "./update-agent-token";

type FakeDb = NonNullable<Parameters<typeof updateAgentToken>[1]>;

function fakeDb(
  membership: { id: string } | null,
  token: { id: string } | null,
) {
  return {
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    agentToken: {
      findFirst: vi.fn().mockResolvedValue(token),
      update: vi.fn().mockResolvedValue(token),
    },
  } as unknown as FakeDb;
}

const input = {
  organizationId: "org_1",
  tokenId: "token_1",
  name: "Cursor",
  userId: "user_1",
};

describe("updateAgentToken", () => {
  it("refuses a caller who is neither owner nor admin of the organization", async () => {
    const db = fakeDb(null, { id: "token_1" });

    await expect(updateAgentToken(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(db.member.findFirst).toHaveBeenCalledWith({
      where: {
        organizationId: "org_1",
        userId: "user_1",
        role: { in: ["owner", "admin"] },
      },
    });
    expect(db.agentToken.update).not.toHaveBeenCalled();
  });

  it("reports a token of another organization as not found", async () => {
    await expect(
      updateAgentToken(input, fakeDb({ id: "member_1" }, null)),
    ).rejects.toThrow(new NotFoundError("API key not found."));
  });

  it("renames the token and changes nothing else", async () => {
    const db = fakeDb({ id: "member_1" }, { id: "token_1" });

    await expect(updateAgentToken(input, db)).resolves.toEqual({
      id: "token_1",
    });
    expect(db.agentToken.update).toHaveBeenCalledWith({
      where: { id: "token_1" },
      data: { name: "Cursor" },
    });
  });
});
