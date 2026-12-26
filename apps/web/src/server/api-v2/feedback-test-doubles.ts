/**
 * The Feedback doubles several v2 tests share: the single read, an import and
 * the guarded writes of an edit.
 *
 * Test-only module: nothing under `src/` imports it at runtime.
 */

import {
  apiV2Prisma,
  attachmentRows,
  feedbackRow,
  ORGANIZATION_ID,
} from "./api-v2-test-doubles";

type StoredFeedback = Record<string, unknown> & {
  id: string;
  projectId: string;
  status: string;
};

/**
 * Stands in for the row, filtered the way the query is: the Feedback is found
 * only when its Project is among the Projects the read may reach.
 */
export function seedFeedback(
  row: Record<string, unknown> & { id: string; projectId: string },
) {
  apiV2Prisma.feedback.findFirst.mockImplementation(
    async ({
      where,
    }: {
      where: { id: string; projectId: { in: string[] } };
    }) =>
      where.id === row.id && where.projectId.in.includes(row.projectId)
        ? row
        : null,
  );
}

export const ALEX = { id: "member_2", name: "Alex Martin" };
export const BUG = { id: "label_bug", name: "Bug" };
export const COPY = { id: "label_copy", name: "Copy" };

/** Alex is the Organization's one Member; Bug and Copy its Labels. */
export function seedTriageRecords() {
  type Lookup = { where: { id: { in: string[] }; organizationId: string } };
  const found = (records: { id: string }[], { where }: Lookup) =>
    records
      .filter(
        ({ id }) =>
          where.organizationId === ORGANIZATION_ID && where.id.in.includes(id),
      )
      .map(({ id }) => ({ id }));

  apiV2Prisma.member.findMany.mockImplementation(async (lookup: Lookup) =>
    found([ALEX], lookup),
  );
  apiV2Prisma.label.findMany.mockImplementation(async (lookup: Lookup) =>
    found([BUG, COPY], lookup),
  );
}

/** The triage columns of a created row, as the read selects them. */
export function storedTriage(data: Record<string, unknown>) {
  const labels = data.labels as { create: { labelId: string }[] } | undefined;
  return {
    assigneeId: data.assigneeId ?? null,
    assignee:
      data.assigneeId === ALEX.id
        ? { id: ALEX.id, user: { name: ALEX.name, email: "a@example.test" } }
        : null,
    priority: data.priority ?? null,
    dueDate: data.dueDate ?? null,
    labels: (labels?.create ?? []).map(({ labelId }) => ({
      labelId,
      label: [BUG, COPY].find((label) => label.id === labelId),
    })),
  };
}

const IMPORT_REVIEWER = {
  id: "reviewer_import",
  name: "Imported feedback",
  isActive: true,
};

/** Stands in for the Feedback table on an import. Returns the rows it holds. */
export function fakeFeedbackImport() {
  const stored: StoredFeedback[] = [];
  apiV2Prisma.reviewer.findFirst.mockResolvedValue(IMPORT_REVIEWER);
  apiV2Prisma.feedback.create.mockImplementation(
    async ({ data }: { data: StoredFeedback }) => {
      const written = Object.fromEntries(
        Object.entries(data).filter(([, value]) => value !== undefined),
      );
      const row = {
        ...feedbackRow(`feedback_${stored.length + 1}`, {
          projectId: data.projectId,
          updatedAt: "2026-12-14T10:00:00.000Z",
        }),
        createdAt: new Date(),
        ...written,
        project: { id: data.projectId, name: "Marketing site" },
        reviewer: { id: IMPORT_REVIEWER.id, name: IMPORT_REVIEWER.name },
        ...storedTriage(data),
      };
      stored.push(row);
      return {
        id: row.id,
        status: row.status,
        description: row.description,
        pageUrl: row.pageUrl,
        createdAt: row.createdAt,
      };
    },
  );
  apiV2Prisma.feedback.findMany.mockImplementation(
    async ({
      where,
    }: {
      where: { id: { in: string[] }; projectId: { in: string[] } };
    }) =>
      // Reversed, so the answer's order is the operation's doing.
      stored
        .filter(
          (row) =>
            where.id.in.includes(row.id) &&
            where.projectId.in.includes(row.projectId),
        )
        .map((row) => ({
          ...row,
          // What the import attached to it.
          attachments: attachmentRows.filter(
            (attachment) => attachment.feedbackId === row.id,
          ),
        }))
        .reverse(),
  );
  return stored;
}

type Where = {
  id: string | { in: string[] };
  projectId?: { in: string[] };
  status?: { in: string[] };
};

/**
 * The reads and guarded writes of an edit, on the one Feedback the fake
 * database holds: the test keeps it, `read` answers it and `write` replaces it.
 */
export function fakeStoredFeedback<Row extends StoredFeedback>(
  read: () => Row,
  write: (row: Row) => void,
) {
  /** Filtered the way Postgres would: id, covered Projects, guarded Status. */
  const matches = (where: Where) => {
    const { id, projectId, status } = read();
    const ids = typeof where.id === "string" ? [where.id] : where.id.in;
    return (
      ids.includes(id) &&
      (!where.projectId || where.projectId.in.includes(projectId)) &&
      (!where.status || where.status.in.includes(status))
    );
  };

  const table = apiV2Prisma.feedback;
  table.findFirst.mockImplementation(async ({ where }: { where: Where }) =>
    matches(where) ? { ...read() } : null,
  );
  table.findMany.mockImplementation(async ({ where }: { where: Where }) =>
    matches(where) ? [{ id: read().id, status: read().status }] : [],
  );
  table.findUniqueOrThrow.mockImplementation(async () => {
    const { id, status, updatedAt } = read();
    return { id, status, updatedAt };
  });
  table.update.mockImplementation(
    async ({ data }: { data: Record<string, unknown> }) => {
      write({ ...read(), ...data });
      return { id: read().id };
    },
  );
  table.updateManyAndReturn.mockImplementation(
    async ({ where, data }: { where: Where; data: { status: string } }) => {
      if (!matches(where)) return [];
      write({ ...read(), ...data });
      return [{ id: read().id, reviewerId: read().reviewerId }];
    },
  );
  // Awaiting reply's own writes: "No reply needed" ends it.
  table.updateMany.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: string; awaitingReplySince?: { not: null } };
      data: Record<string, unknown>;
    }) => {
      const { id, awaitingReplySince } = read();
      if (where.id !== id) return { count: 0 };
      if (where.awaitingReplySince && awaitingReplySince === null) {
        return { count: 0 };
      }
      write({ ...read(), ...data });
      return { count: 1 };
    },
  );
}
