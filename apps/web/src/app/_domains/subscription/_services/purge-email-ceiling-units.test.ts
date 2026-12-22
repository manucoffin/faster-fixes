import { describe, expect, it, vi } from "vitest";

import { purgeEmailCeilingUnits } from "./purge-email-ceiling-units";

const NOW = new Date("2026-12-15T03:45:00.000Z");

function fakePrisma(createdAts: Date[]) {
  let rows = createdAts.map((createdAt) => ({ createdAt }));
  const deleteMany = vi.fn(
    async ({ where }: { where: { createdAt: { lt: Date } } }) => {
      const kept = rows.filter(
        (row) => row.createdAt.getTime() >= where.createdAt.lt.getTime(),
      );
      const count = rows.length - kept.length;
      rows = kept;
      return { count };
    },
  );
  return { prisma: { emailCeilingUnit: { deleteMany } }, rows: () => rows };
}

describe("purgeEmailCeilingUnits", () => {
  it("deletes the units older than the longest period and keeps the others", async () => {
    const fake = fakePrisma([
      new Date("2026-11-13T03:44:59.999Z"),
      new Date("2026-11-13T03:45:00.000Z"),
      // Within the longest period, so a current period may still count it.
      new Date("2026-11-15T00:00:00.000Z"),
    ]);

    const result = await purgeEmailCeilingUnits({
      prisma: fake.prisma,
      now: () => NOW,
    });

    expect(result).toEqual({ deletedEmailCeilingUnits: 1 });
    expect(fake.rows()).toEqual([
      { createdAt: new Date("2026-11-13T03:45:00.000Z") },
      { createdAt: new Date("2026-11-15T00:00:00.000Z") },
    ]);
  });

  it("deletes nothing when every unit may still be counted", async () => {
    const fake = fakePrisma([new Date("2026-12-01T00:00:00.000Z")]);

    const result = await purgeEmailCeilingUnits({
      prisma: fake.prisma,
      now: () => NOW,
    });

    expect(result).toEqual({ deletedEmailCeilingUnits: 0 });
  });
});
