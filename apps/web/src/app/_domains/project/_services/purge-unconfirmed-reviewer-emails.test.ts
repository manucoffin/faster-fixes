import { describe, expect, it, vi } from "vitest";

import { purgeUnconfirmedReviewerEmails } from "./purge-unconfirmed-reviewer-emails";

const NOW = new Date("2026-12-18T10:25:00.000Z");
const DAY = 24 * 3_600_000;

type Row = {
  id: string;
  email: string | null;
  pendingEmail: string | null;
  pendingEmailRequestedAt: Date | null;
};

function fakePrisma(initial: Row[]) {
  const rows = initial.map((row) => ({ ...row }));
  const updateMany = vi.fn(
    async ({
      where,
      data,
    }: {
      where: {
        pendingEmail: { not: null };
        pendingEmailRequestedAt: { lte: Date };
      };
      data: { pendingEmail: null; pendingEmailRequestedAt: null };
    }) => {
      const matched = rows.filter(
        (row) =>
          row.pendingEmail !== where.pendingEmail.not &&
          row.pendingEmailRequestedAt !== null &&
          row.pendingEmailRequestedAt <= where.pendingEmailRequestedAt.lte,
      );
      for (const row of matched) Object.assign(row, data);
      return { count: matched.length };
    },
  );
  return {
    prisma: { reviewer: { updateMany } },
    row: (id: string) => rows.find((row) => row.id === id),
  };
}

function ago(ms: number) {
  return new Date(NOW.getTime() - ms);
}

describe("purgeUnconfirmedReviewerEmails", () => {
  it("erases an awaiting address older than 7 days and leaves a younger one", async () => {
    const fake = fakePrisma([
      {
        id: "old",
        email: null,
        pendingEmail: "old@client.example",
        pendingEmailRequestedAt: ago(7 * DAY + 1),
      },
      {
        id: "young",
        email: null,
        pendingEmail: "young@client.example",
        pendingEmailRequestedAt: ago(7 * DAY - 60_000),
      },
    ]);

    const result = await purgeUnconfirmedReviewerEmails({
      prisma: fake.prisma,
      now: () => NOW,
    });

    expect(result).toEqual({ erasedAddresses: 1 });
    expect(fake.row("old")).toMatchObject({
      pendingEmail: null,
      pendingEmailRequestedAt: null,
    });
    expect(fake.row("young")).toMatchObject({
      pendingEmail: "young@client.example",
      pendingEmailRequestedAt: ago(7 * DAY - 60_000),
    });
  });

  it("erases the address awaiting on the dot of its 7 days, when its link stops working", async () => {
    const fake = fakePrisma([
      {
        id: "due",
        email: null,
        pendingEmail: "due@client.example",
        pendingEmailRequestedAt: ago(7 * DAY),
      },
    ]);

    await purgeUnconfirmedReviewerEmails({
      prisma: fake.prisma,
      now: () => NOW,
    });

    expect(fake.row("due")?.pendingEmail).toBeNull();
  });

  it("never touches a confirmed address, even beside an expired awaiting one", async () => {
    const fake = fakePrisma([
      {
        id: "changing",
        email: "marie@client.example",
        pendingEmail: "new@client.example",
        pendingEmailRequestedAt: ago(30 * DAY),
      },
      {
        id: "confirmed",
        email: "jane@client.example",
        pendingEmail: null,
        pendingEmailRequestedAt: null,
      },
    ]);

    await purgeUnconfirmedReviewerEmails({
      prisma: fake.prisma,
      now: () => NOW,
    });

    expect(fake.row("changing")).toMatchObject({
      email: "marie@client.example",
      pendingEmail: null,
    });
    expect(fake.row("confirmed")).toMatchObject({
      email: "jane@client.example",
    });
  });
});
