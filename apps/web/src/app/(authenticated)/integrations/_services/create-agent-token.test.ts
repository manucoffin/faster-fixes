import { BadRequestError, ForbiddenError } from "@/server/errors/domain-errors";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAgentToken } from "./create-agent-token";
import type { CreateAgentTokenInput } from "./create-agent-token.schema";

type FakeDb = NonNullable<Parameters<typeof createAgentToken>[1]>;

function fakeDb(membership: { id: string } | null) {
  return {
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    agentToken: { create: vi.fn().mockResolvedValue({ id: "token_1" }) },
  } as unknown as FakeDb;
}

const input: CreateAgentTokenInput & { userId: string } = {
  organizationId: "org_1",
  name: "Claude Code",
  scopes: ["feedbacks:read", "feedbacks:write"],
  expiry: "never",
  userId: "user_1",
};

const now = new Date("2026-12-14T12:00:00Z");

describe("createAgentToken", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("refuses a caller who is neither owner nor admin of the organization", async () => {
    const db = fakeDb(null);

    await expect(createAgentToken(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(db.member.findFirst).toHaveBeenCalledWith({
      where: {
        organizationId: "org_1",
        userId: "user_1",
        role: { in: ["owner", "admin"] },
      },
    });
    expect(db.agentToken.create).not.toHaveBeenCalled();
  });

  it("issues an ff_api_ token and stores only its hash and last four characters", async () => {
    const db = fakeDb({ id: "member_1" });

    const { rawToken } = await createAgentToken(input, db);

    expect(rawToken).toMatch(/^ff_api_[0-9a-f]{64}$/);
    expect(db.agentToken.create).toHaveBeenCalledWith({
      data: {
        name: "Claude Code",
        tokenHash: createHash("sha256").update(rawToken).digest("hex"),
        tokenLastFour: rawToken.slice(-4),
        organizationId: "org_1",
        scopes: ["feedbacks:read", "feedbacks:write"],
        createdById: "member_1",
        expiresAt: null,
      },
    });
  });

  it.each([
    ["30", "2027-01-13T12:00:00.000Z"],
    ["90", "2027-03-14T12:00:00.000Z"],
    ["365", "2027-12-14T12:00:00.000Z"],
  ] as const)("expires %s days after creation", async (expiry, expiresAt) => {
    const db = fakeDb({ id: "member_1" });

    await createAgentToken({ ...input, expiry }, db);

    expect(db.agentToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ expiresAt: new Date(expiresAt) }),
    });
  });

  it("refuses comments:reply without comments:write", async () => {
    const db = fakeDb({ id: "member_1" });

    await expect(
      createAgentToken(
        { ...input, scopes: ["comments:read", "comments:reply"] },
        db,
      ),
    ).rejects.toThrow(
      new BadRequestError(
        "Replying to comments requires write access to comments.",
      ),
    );
    expect(db.agentToken.create).not.toHaveBeenCalled();
  });

  it("grants comments:reply alongside comments:write", async () => {
    const db = fakeDb({ id: "member_1" });

    await createAgentToken(
      { ...input, scopes: ["comments:write", "comments:reply"] },
      db,
    );

    expect(db.agentToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        scopes: ["comments:write", "comments:reply"],
      }),
    });
  });
});
