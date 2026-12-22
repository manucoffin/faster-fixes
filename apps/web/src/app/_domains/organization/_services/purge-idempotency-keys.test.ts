import { describe, expect, it, vi } from "vitest";

import { purgeIdempotencyKeys } from "./purge-idempotency-keys";

const NOW = new Date("2026-12-14T12:00:00.000Z");

function fakePrisma(expiresAts: Date[]) {
  let rows = expiresAts.map((expiresAt) => ({ expiresAt }));
  const deleteMany = vi.fn(
    async ({ where }: { where: { expiresAt: { lte: Date } } }) => {
      const kept = rows.filter(
        (row) => row.expiresAt.getTime() > where.expiresAt.lte.getTime(),
      );
      const count = rows.length - kept.length;
      rows = kept;
      return { count };
    },
  );
  return { prisma: { apiIdempotencyKey: { deleteMany } }, rows: () => rows };
}

describe("purgeIdempotencyKeys", () => {
  it("deletes the Idempotency-Key records past their 24 hours and keeps the others", async () => {
    const fake = fakePrisma([
      new Date("2026-12-14T11:59:59.000Z"),
      NOW,
      new Date("2026-12-14T12:00:01.000Z"),
    ]);

    const result = await purgeIdempotencyKeys({
      prisma: fake.prisma,
      now: () => NOW,
    });

    expect(result).toEqual({ deletedIdempotencyKeys: 2 });
    expect(fake.rows()).toEqual([
      { expiresAt: new Date("2026-12-14T12:00:01.000Z") },
    ]);
  });

  it("deletes nothing when no record has expired", async () => {
    const fake = fakePrisma([new Date("2026-12-15T09:00:00.000Z")]);

    const result = await purgeIdempotencyKeys({
      prisma: fake.prisma,
      now: () => NOW,
    });

    expect(result).toEqual({ deletedIdempotencyKeys: 0 });
  });
});
