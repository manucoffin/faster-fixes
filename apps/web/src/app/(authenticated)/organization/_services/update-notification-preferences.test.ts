import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

const { getNotificationPreferences } =
  await import("./get-notification-preferences");
const { updateNotificationPreferences } =
  await import("./update-notification-preferences");

type FakeDb = NonNullable<Parameters<typeof updateNotificationPreferences>[1]>;

type StoredMember = {
  id: string;
  organizationId: string;
  userId: string;
  role: string;
  emailOnReviewerReply: boolean;
};

/** One User who is a Member of two Organizations, with every Role covered. */
function fakeWorld() {
  const members: StoredMember[] = [
    {
      id: "member_1",
      organizationId: "org_1",
      userId: "user_1",
      role: "member",
      emailOnReviewerReply: true,
    },
    {
      id: "member_2",
      organizationId: "org_2",
      userId: "user_1",
      role: "owner",
      emailOnReviewerReply: true,
    },
  ];

  const db = {
    member: {
      findFirst: vi.fn(
        async ({
          where,
        }: {
          where: { organizationId: string; userId: string };
        }) =>
          members.find(
            (member) =>
              member.organizationId === where.organizationId &&
              member.userId === where.userId,
          ) ?? null,
      ),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: { emailOnReviewerReply: boolean };
        }) => {
          const member = members.find((stored) => stored.id === where.id);
          if (!member) throw new NotFoundError("No such member in the fake.");
          member.emailOnReviewerReply = data.emailOnReviewerReply;
          return member;
        },
      ),
    },
  } as unknown as FakeDb;

  return { db };
}

describe("the Member's email switch", () => {
  it("is on by default", async () => {
    const { db } = fakeWorld();

    await expect(
      getNotificationPreferences(
        { organizationId: "org_1", userId: "user_1" },
        db,
      ),
    ).resolves.toEqual({ emailOnReviewerReply: true });
  });

  it("can be turned off by a Member of any Role", async () => {
    const { db } = fakeWorld();

    await expect(
      updateNotificationPreferences(
        {
          organizationId: "org_1",
          userId: "user_1",
          emailOnReviewerReply: false,
        },
        db,
      ),
    ).resolves.toEqual({ emailOnReviewerReply: false });
    await expect(
      getNotificationPreferences(
        { organizationId: "org_1", userId: "user_1" },
        db,
      ),
    ).resolves.toEqual({ emailOnReviewerReply: false });
  });

  it("applies to the Organization it was set in and to no other", async () => {
    const { db } = fakeWorld();

    await updateNotificationPreferences(
      {
        organizationId: "org_1",
        userId: "user_1",
        emailOnReviewerReply: false,
      },
      db,
    );

    await expect(
      getNotificationPreferences(
        { organizationId: "org_2", userId: "user_1" },
        db,
      ),
    ).resolves.toEqual({ emailOnReviewerReply: true });
  });

  it("can be turned back on", async () => {
    const { db } = fakeWorld();

    await updateNotificationPreferences(
      {
        organizationId: "org_1",
        userId: "user_1",
        emailOnReviewerReply: false,
      },
      db,
    );
    await updateNotificationPreferences(
      {
        organizationId: "org_1",
        userId: "user_1",
        emailOnReviewerReply: true,
      },
      db,
    );

    await expect(
      getNotificationPreferences(
        { organizationId: "org_1", userId: "user_1" },
        db,
      ),
    ).resolves.toEqual({ emailOnReviewerReply: true });
  });

  it("is refused to someone who is not a Member of the Organization", async () => {
    const { db } = fakeWorld();

    await expect(
      getNotificationPreferences(
        { organizationId: "org_3", userId: "user_1" },
        db,
      ),
    ).rejects.toThrow(ForbiddenError);
    await expect(
      updateNotificationPreferences(
        {
          organizationId: "org_3",
          userId: "user_1",
          emailOnReviewerReply: false,
        },
        db,
      ),
    ).rejects.toThrow(ForbiddenError);
    expect(db.member.update).not.toHaveBeenCalled();
  });
});
