import { vi } from "vitest";

type Row = Record<string, unknown> & { id: string };
type Where = Record<string, unknown>;

/** A ready, unattached Attachment the Member `user_1` uploaded in `org_1`. */
export function uploadedAttachment(
  id: string,
  overrides: Partial<Row> = {},
): Row {
  return {
    id,
    organizationId: "org_1",
    assetId: `asset_${id}`,
    filename: `${id}.pdf`,
    state: "ready",
    feedbackId: null,
    commentId: null,
    comment: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    uploaderKind: "user",
    uploaderUserId: "user_1",
    uploaderReviewerId: null,
    uploaderTokenId: null,
    ...overrides,
  };
}

// Postgres on the attachment table: equality, `null` and `{ in }` conditions.
function matches(row: Row, where: Where) {
  return Object.entries(where).every(([field, condition]) =>
    condition !== null && typeof condition === "object" && "in" in condition
      ? (condition.in as unknown[]).includes(row[field])
      : (row[field] ?? null) === condition,
  );
}

/**
 * The attachment table on the Free plan, `storedBytes` already used. It applies
 * the writes in memory, so a case asserts the rows it ends up holding.
 */
export function fakeAttachmentDb<TDb>({
  attachments = [] as Row[],
  storedBytes = 0,
} = {}) {
  const rows = attachments.map((row) => ({ ...row }));
  const assets: Record<string, unknown>[] = [];
  const find = (where: Where) => rows.filter((row) => matches(row, where));
  const remove = (where: Where) => {
    const found = find(where);
    for (const row of found) rows.splice(rows.indexOf(row), 1);
    return { count: found.length };
  };
  const db = {
    rows,
    assets,
    attachment: {
      findFirst: vi.fn(async ({ where }: { where: Where }) => {
        return find(where)[0] ?? null;
      }),
      findMany: vi.fn(async ({ where }: { where: Where }) => find(where)),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: `attachment_${rows.length + 1}`,
          feedbackId: null,
          commentId: null,
          comment: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        rows.push(row);
        return row;
      }),
      update: vi.fn(
        async ({
          where,
          data: { asset, ...data },
        }: {
          where: Where;
          data: { asset: { create: Record<string, unknown> } };
        }) => {
          assets.push(asset.create);
          return Object.assign(find(where)[0] ?? {}, data);
        },
      ),
      updateMany: vi.fn(
        async ({ where, data }: { where: Where; data: Partial<Row> }) => {
          const found = find(where);
          for (const row of found) Object.assign(row, data);
          return { count: found.length };
        },
      ),
      delete: vi.fn(async ({ where }: { where: Where }) => remove(where)),
      deleteMany: vi.fn(async ({ where }: { where: Where }) => remove(where)),
      groupBy: vi.fn(async () => [
        { state: "ready", _sum: { size: storedBytes } },
      ]),
    },
    subscription: { findFirst: vi.fn().mockResolvedValue(null) },
    $queryRaw: vi.fn().mockResolvedValue([]),
    $transaction: (run: (tx: unknown) => unknown) => run(db),
  };
  return db as typeof db & TDb;
}
