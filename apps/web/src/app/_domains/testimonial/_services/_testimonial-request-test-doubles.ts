import { vi } from "vitest";

type RequestRow = { id: string; token: string; status: string };

/**
 * Serves the row by token and applies the guarded write in memory, so a test
 * reads the resulting state instead of the query. `servedRow` lets the read
 * return a stale copy, as when another submission closes the request between
 * the read and the write.
 */
export function testimonialRequestTable(
  row: RequestRow | null,
  servedRow = row,
) {
  return {
    findUnique: vi.fn(async ({ where }: { where: { token: string } }) =>
      servedRow && servedRow.token === where.token ? { ...servedRow } : null,
    ),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { id: string; status: string };
        data: { status: string; closedAt: Date };
      }) => {
        if (!row || row.id !== where.id || row.status !== where.status) {
          return { count: 0 };
        }
        Object.assign(row, data);
        return { count: 1 };
      },
    ),
  };
}
