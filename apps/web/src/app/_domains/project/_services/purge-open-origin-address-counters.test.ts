import { describe, expect, it, vi } from "vitest";

import { purgeOpenOriginAddressCounters } from "./purge-open-origin-address-counters";

const NOW = new Date("2026-12-17T10:05:00.000Z");
const HOUR = 3_600_000;
const EXPIRED = BigInt(NOW.getTime() - HOUR - 1);
const CURRENT = BigInt(NOW.getTime() - HOUR + 1);

type Row = { key: string; lastRequest: bigint };

function fakePrisma(initial: Row[]) {
  let rows = [...initial];
  const deleteMany = vi.fn(
    async ({
      where,
    }: {
      where: {
        OR: { key: { startsWith: string } }[];
        lastRequest: { lt: bigint };
      };
    }) => {
      const kept = rows.filter(
        (row) =>
          !(
            where.OR.some(({ key }) => row.key.startsWith(key.startsWith)) &&
            row.lastRequest < where.lastRequest.lt
          ),
      );
      const count = rows.length - kept.length;
      rows = kept;
      return { count };
    },
  );
  return {
    prisma: { rateLimit: { deleteMany } },
    keys: () => rows.map(({ key }) => key),
  };
}

describe("purgeOpenOriginAddressCounters", () => {
  it("deletes the expired counters per address and no other", async () => {
    const fake = fakePrisma([
      { key: "v1:open:submit:address:fp_old", lastRequest: EXPIRED },
      { key: "v1:open:create:address:fp_old", lastRequest: EXPIRED },
      { key: "v1:open:submit:address:fp_current", lastRequest: CURRENT },
      { key: "v1:open:create:address:fp_current", lastRequest: CURRENT },
      // The Project's own counters and every other limiter stay.
      { key: "v1:open:submit:project_1", lastRequest: EXPIRED },
      { key: "v1:open:create:project_1", lastRequest: EXPIRED },
      { key: "v1:open:read:project_1", lastRequest: EXPIRED },
      { key: "v1:submit:project_1", lastRequest: EXPIRED },
      { key: "203.0.113.7/sign-in/email", lastRequest: EXPIRED },
    ]);

    const result = await purgeOpenOriginAddressCounters({
      prisma: fake.prisma,
      now: () => NOW,
    });

    expect(result).toEqual({ deletedAddressCounters: 2 });
    expect(fake.keys()).toEqual([
      "v1:open:submit:address:fp_current",
      "v1:open:create:address:fp_current",
      "v1:open:submit:project_1",
      "v1:open:create:project_1",
      "v1:open:read:project_1",
      "v1:submit:project_1",
      "203.0.113.7/sign-in/email",
    ]);
  });
});
