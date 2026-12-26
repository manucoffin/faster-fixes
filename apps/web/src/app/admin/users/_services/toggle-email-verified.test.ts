import { NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

const { toggleEmailVerified } = await import("./toggle-email-verified");

function fakeDb(user: { id: string } | null) {
  return {
    user: {
      findUnique: vi.fn().mockResolvedValue(user),
      update: vi.fn().mockResolvedValue({
        id: "user_1",
        email: "user@example.com",
        emailVerified: true,
      }),
    },
  } as unknown as NonNullable<Parameters<typeof toggleEmailVerified>[1]>;
}

describe("toggleEmailVerified", () => {
  it("reports an unknown User as a not found domain error", async () => {
    await expect(
      toggleEmailVerified(
        { userId: "absent", emailVerified: true },
        fakeDb(null),
      ),
    ).rejects.toThrow(new NotFoundError("User not found"));
  });

  it("stores the new verification state and returns the User", async () => {
    const db = fakeDb({ id: "user_1" });

    await expect(
      toggleEmailVerified({ userId: "user_1", emailVerified: true }, db),
    ).resolves.toEqual({
      id: "user_1",
      email: "user@example.com",
      emailVerified: true,
    });
    expect(db.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "user_1" },
        data: { emailVerified: true },
      }),
    );
  });
});
