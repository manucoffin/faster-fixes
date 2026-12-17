/**
 * Shared doubles for the public widget API route tests. They live here, next to
 * the routes they serve, so the submit/list, edit/delete, screenshot and widget
 * config route tests drive the same database, storage and Inngest fakes through
 * the same defaults. The Replies route reads and writes Comments through
 * `commentTable`.
 *
 * Only the database client and the external modules (storage, Inngest) are
 * faked. The request helpers (Project resolution, Allowed origins matching,
 * Reviewer token validation, the rate limit counter, the Plan limit check) run
 * for real on top of the database fake, so relocating them leaves these tests
 * untouched.
 *
 * Test-only module: nothing under `src/` imports it at runtime.
 */

import { NextRequest } from "next/server";
import { vi } from "vitest";

export const ORGANIZATION_ID = "organization_1";
export const ORGANIZATION_NAME = "Acme Studio";
export const PROJECT_ID = "project_1";
export const PROJECT_PUBLIC_ID = "proj_public_1";
export const PROJECT_DOMAIN = "client.test";
export const ALLOWED_ORIGIN = "https://client.test";
/** An Extra origin of the Project, on another domain than its own. */
export const EXTRA_ORIGIN_HOST = "client-preview.vercel.app";
export const EXTRA_ORIGIN = `https://${EXTRA_ORIGIN_HOST}`;
/** An Open origin, inside the Project's domain. */
export const OPEN_ORIGIN_HOST = "staging.client.test";
export const OPEN_ORIGIN = `https://${OPEN_ORIGIN_HOST}`;
export const REVIEWER_ID = "reviewer_1";
export const REVIEWER_NAME = "Dana";
export const REVIEWER_TOKEN = "reviewer_token_characterization";
export const OTHER_REVIEWER_ID = "reviewer_2";
export const FEEDBACK_ID = "feedback_1";
export const SIGNED_ASSET_URL = "https://assets.example.test/signed";
export const SCREENSHOT_ASSET_ID = "asset_1";
export const STORAGE_BUCKET = "feedback-assets";

export function projectRow(overrides: Record<string, unknown> = {}) {
  return {
    id: PROJECT_ID,
    publicId: PROJECT_PUBLIC_ID,
    organizationId: ORGANIZATION_ID,
    domain: PROJECT_DOMAIN,
    extraOrigins: [EXTRA_ORIGIN_HOST],
    sharedReview: true,
    widgetConfig: null,
    openOrigins: [],
    ...overrides,
  };
}

export function reviewerRow(overrides: Record<string, unknown> = {}) {
  return {
    id: REVIEWER_ID,
    projectId: PROJECT_ID,
    name: REVIEWER_NAME,
    isActive: true,
    createdVia: "member",
    tokenEncrypted: "encrypted_reviewer_token",
    ...overrides,
  };
}

/**
 * A Reviewer born on an Open origin whose token their browser made, nobody
 * having used "New link" for them.
 */
export function browserHeldReviewerRow(
  overrides: Record<string, unknown> = {},
) {
  return reviewerRow({
    createdVia: "open_origin",
    tokenEncrypted: null,
    ...overrides,
  });
}

/** A stored Feedback, as the edit and delete routes read it back. */
export function feedbackRow(overrides: Record<string, unknown> = {}) {
  return {
    id: FEEDBACK_ID,
    projectId: PROJECT_ID,
    reviewerId: REVIEWER_ID,
    origin: "widget",
    description: "The submit button does nothing",
    // Urgent: no answer to the Widget may carry the team's Priority.
    priority: 4,
    // Nor its due date.
    dueDate: new Date("2026-12-11T00:00:00.000Z"),
    // Nor its Labels.
    labels: [{ label: { id: "label_1", name: "Bug" } }],
    ...overrides,
  };
}

// A recent period start, so the current month of a paid Plan always holds now.
export const SUBSCRIPTION_PERIOD_START = new Date(Date.now() - 60 * 60 * 1000);

/** An active paid Subscription, as the Plan resolution reads it back. */
export function subscriptionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "subscription_1",
    referenceId: ORGANIZATION_ID,
    plan: "pro",
    status: "active",
    createdAt: SUBSCRIPTION_PERIOD_START,
    periodStart: SUBSCRIPTION_PERIOD_START,
    periodEnd: null,
    ...overrides,
  };
}

export const widgetApiPrisma = {
  project: { findFirst: vi.fn() },
  reviewer: { findFirst: vi.fn(), create: vi.fn() },
  subscription: { findFirst: vi.fn() },
  asset: { findMany: vi.fn(), deleteMany: vi.fn() },
  attachment: {
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
    groupBy: vi.fn(),
  },
  feedback: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  comment: { findMany: vi.fn(), create: vi.fn() },
  organization: { findUnique: vi.fn() },
  narratedRecordingUsage: { count: vi.fn(), create: vi.fn() },
  activityEntry: { create: vi.fn(), createMany: vi.fn() },
  webhookEventSnapshot: { deleteMany: vi.fn() },
  webhookDelivery: { updateMany: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
};

export const getSignedAssetUrlDouble = vi.fn();

/** The files the storage double holds, by key. */
export const storedObjects = new Map<string, Buffer>();

/** The storage objects module, over `storedObjects`. */
export const storageObjectsDouble = {
  putStorageObject: vi.fn(),
  deleteStorageObject: vi.fn(),
  getStorageObjectUrl: vi.fn(),
};

/** The Attachment rows the database double holds, by id. */
export const attachmentTable = new Map<string, Record<string, unknown>>();

const ATTACHMENT_CREATED_AT = new Date("2026-01-02T03:00:00.000Z");

/** A `ready` Attachment of the Reviewer, not attached yet. */
export function attachmentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "attachment_1",
    organizationId: ORGANIZATION_ID,
    filename: "brief.pdf",
    contentType: "application/pdf",
    size: 1200,
    state: "ready",
    feedbackId: null,
    commentId: null,
    comment: null,
    uploaderKind: "reviewer",
    uploaderReviewerId: REVIEWER_ID,
    uploaderUserId: null,
    uploaderTokenId: null,
    createdAt: ATTACHMENT_CREATED_AT,
    updatedAt: ATTACHMENT_CREATED_AT,
    ...overrides,
  };
}

/** A signed read of an Attachment, as the storage double signs it. */
export function signedAttachmentUrl(id: string) {
  return `https://storage.test/attachments/${ORGANIZATION_ID}/${id}/file?signed`;
}

// Whether a row matches a `where` of plain values and `{ in: [...] }`.
function matchesWhere(
  row: Record<string, unknown>,
  where: Record<string, unknown>,
) {
  return Object.entries(where).every(([field, value]) => {
    if (value && typeof value === "object" && "in" in value) {
      return (value.in as unknown[]).includes(row[field]);
    }
    return row[field] === value;
  });
}

function rowsWhere(where: Record<string, unknown> = {}) {
  return [...attachmentTable.values()].filter((row) =>
    matchesWhere(row, where),
  );
}

function resetAttachmentDoubles() {
  attachmentTable.clear();
  storedObjects.clear();

  const attachment = widgetApiPrisma.attachment;
  attachment.findMany.mockImplementation(
    ({ where }: { where?: Record<string, unknown> } = {}) =>
      Promise.resolve(rowsWhere(where)),
  );
  attachment.create.mockImplementation(
    ({ data }: { data: Record<string, unknown> }) => {
      const row = attachmentRow({
        id: `attachment_${attachmentTable.size + 1}`,
        ...data,
      });
      attachmentTable.set(row.id, row);
      return Promise.resolve(row);
    },
  );
  attachment.update.mockImplementation(
    ({
      where,
      data,
    }: {
      where: { id: string };
      data: Record<string, unknown>;
    }) => {
      const row = attachmentTable.get(where.id);
      if (!row) return Promise.reject(new Error("Record not found"));
      const { asset: _asset, ...columns } = data;
      Object.assign(row, columns);
      return Promise.resolve(row);
    },
  );
  attachment.updateMany.mockImplementation(
    ({
      where,
      data,
    }: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => {
      const rows = rowsWhere(where);
      for (const row of rows) Object.assign(row, data);
      return Promise.resolve({ count: rows.length });
    },
  );
  attachment.delete.mockImplementation(
    ({ where }: { where: { id: string } }) => {
      attachmentTable.delete(where.id);
      return Promise.resolve({});
    },
  );
  attachment.deleteMany.mockImplementation(
    ({ where }: { where: Record<string, unknown> }) => {
      const rows = rowsWhere(where);
      for (const row of rows) attachmentTable.delete(String(row.id));
      return Promise.resolve({ count: rows.length });
    },
  );
  attachment.groupBy.mockImplementation(() => {
    const sums = new Map<string, number>();
    for (const row of attachmentTable.values()) {
      const state = String(row.state);
      sums.set(state, (sums.get(state) ?? 0) + Number(row.size));
    }
    return Promise.resolve(
      [...sums].map(([state, size]) => ({ state, _sum: { size } })),
    );
  });

  storageObjectsDouble.putStorageObject.mockImplementation(
    ({ key, body }: { key: string; body: Buffer }) => {
      storedObjects.set(key, body);
      return Promise.resolve();
    },
  );
  storageObjectsDouble.deleteStorageObject.mockImplementation(
    ({ key }: { key: string }) => {
      storedObjects.delete(key);
      return Promise.resolve();
    },
  );
  storageObjectsDouble.getStorageObjectUrl.mockImplementation(
    ({ key }: { key: string }) =>
      Promise.resolve(`https://storage.test/${key}?signed`),
  );
}
/** The Comment rows the database double holds, oldest first. */
export const commentTable: Record<string, unknown>[] = [];

const COMMENT_CREATED_AT = new Date("2026-01-03T09:00:00.000Z");

/** A stored Comment, its author as `reviewerReplySelect` reads it. */
export function commentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "comment_1",
    feedbackId: FEEDBACK_ID,
    visibility: "reviewer",
    body: "Fixed on staging, can you check?",
    createdAt: COMMENT_CREATED_AT,
    authorKind: "user",
    authorName: "Alex Member",
    authorUser: { name: "Alex Member" },
    authorReviewer: null,
    // Never sent to a Reviewer.
    authorTokenId: null,
    notifiedAt: null,
    ...overrides,
  };
}

// The `ready` Attachments of a Comment, as `parentAttachmentsSelect` reads them.
function commentAttachments(commentId: unknown) {
  return [...attachmentTable.values()].filter(
    (row) => row.commentId === commentId && row.state === "ready",
  );
}

function resetCommentDoubles() {
  commentTable.length = 0;

  widgetApiPrisma.comment.findMany.mockImplementation(
    ({ where = {} }: { where?: Record<string, unknown> } = {}) =>
      Promise.resolve(
        commentTable
          .filter((row) => matchesWhere(row, where))
          .map((row) => ({
            ...row,
            attachments: commentAttachments(row.id),
          })),
      ),
  );
  widgetApiPrisma.comment.create.mockImplementation(
    ({ data }: { data: Record<string, unknown> }) => {
      const author =
        data.authorKind === "reviewer"
          ? { name: String(data.authorName) }
          : null;
      const row = commentRow({
        id: `comment_${commentTable.length + 1}`,
        createdAt: new Date(),
        authorUser: null,
        authorReviewer: author,
        ...data,
      });
      commentTable.push(row);
      return Promise.resolve(row);
    },
  );
  widgetApiPrisma.organization.findUnique.mockResolvedValue({
    name: ORGANIZATION_NAME,
  });
}

export const inngestSendDouble = vi.fn();
export const putObjectDouble = vi.fn();
export const deleteObjectsDouble = vi.fn();
export const createAssetDouble = vi.fn();

/**
 * Defaults that let a well-formed request reach its handler body: a resolvable
 * Project, an active Reviewer, a rate limit window with room left, and a free
 * plan well under its Feedback ceiling. Each test narrows from there.
 */
export function resetWidgetApiDoubles() {
  vi.clearAllMocks();

  widgetApiPrisma.project.findFirst.mockResolvedValue(projectRow());
  widgetApiPrisma.reviewer.findFirst.mockResolvedValue(reviewerRow());
  widgetApiPrisma.subscription.findFirst.mockResolvedValue(null);
  widgetApiPrisma.feedback.count.mockResolvedValue(0);
  widgetApiPrisma.feedback.findFirst.mockResolvedValue(feedbackRow());
  widgetApiPrisma.feedback.findUnique.mockResolvedValue(feedbackRow());
  widgetApiPrisma.feedback.findMany.mockResolvedValue([]);
  widgetApiPrisma.narratedRecordingUsage.count.mockResolvedValue(0);
  widgetApiPrisma.narratedRecordingUsage.create.mockResolvedValue({});
  // The batch form: every operation has already been issued, so the
  // transaction settles them together. The interactive form runs on the
  // double itself.
  widgetApiPrisma.$transaction.mockImplementation((operations: unknown) => {
    if (Array.isArray(operations)) return Promise.all(operations);
    if (typeof operations === "function") {
      const run = operations as (client: typeof widgetApiPrisma) => unknown;
      return run(widgetApiPrisma);
    }
    return undefined;
  });
  widgetApiPrisma.webhookEventSnapshot.deleteMany.mockResolvedValue({
    count: 0,
  });
  widgetApiPrisma.webhookDelivery.updateMany.mockResolvedValue({ count: 0 });
  allowRateLimit();
  // The counters per address of an Open origin are keyed by a hash under a
  // key derived from the auth secret.
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");

  getSignedAssetUrlDouble.mockResolvedValue(SIGNED_ASSET_URL);
  inngestSendDouble.mockResolvedValue(undefined);
  putObjectDouble.mockResolvedValue(undefined);
  deleteObjectsDouble.mockResolvedValue({ errors: [] });
  widgetApiPrisma.asset.findMany.mockResolvedValue([]);
  widgetApiPrisma.asset.deleteMany.mockResolvedValue({ count: 0 });
  resetAttachmentDoubles();
  resetCommentDoubles();
  widgetApiPrisma.feedback.updateMany.mockResolvedValue({ count: 1 });
  createAssetDouble.mockResolvedValue({ id: SCREENSHOT_ASSET_ID });

  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
}

/** The rate limit counter, as `checkRateLimit`'s raw upsert returns it. */
function rateLimitRow(count: number, windowStartOffsetMs: number) {
  return [{ count, lastRequest: BigInt(Date.now() - windowStartOffsetMs) }];
}

/**
 * The rate limit rows the database double holds, by key, as the limiter's
 * upsert leaves them: a fixed window anchored at its first request.
 */
export const rateLimitTable = new Map<
  string,
  { count: number; lastRequest: bigint }
>();

// The values `checkRateLimit` passes its upsert: id, key, now, then the
// window's start twice and now again.
function upsertRateLimitRow(
  _query: TemplateStringsArray,
  _id: string,
  key: string,
  now: bigint,
  windowStart: bigint,
) {
  const row = rateLimitTable.get(key);
  const next =
    !row || row.lastRequest < windowStart
      ? { count: 1, lastRequest: now }
      : { count: row.count + 1, lastRequest: row.lastRequest };
  rateLimitTable.set(key, next);
  return Promise.resolve([next]);
}

/** Every counter starts empty and counts each charge in `rateLimitTable`. */
export function allowRateLimit() {
  rateLimitTable.clear();
  widgetApiPrisma.$queryRaw.mockImplementation(upsertRateLimitRow);
}

/**
 * Sets a counter of `rateLimitTable` to `count` charges, its window opened
 * `windowStartOffsetMs` ago.
 */
export function fillRateLimit(
  key: string,
  count: number,
  windowStartOffsetMs = 0,
) {
  rateLimitTable.set(key, {
    count,
    lastRequest: BigInt(Date.now() - windowStartOffsetMs),
  });
}

/** Pushes the counter past any widget ceiling, 30 minutes into the window. */
export function blockRateLimit() {
  widgetApiPrisma.$queryRaw.mockResolvedValue(rateLimitRow(100_000, 1_800_000));
}

type WidgetRequestInit = {
  method?: string;
  /** Omitted → the Project public ID. `null` → no `x-api-key` header. */
  apiKey?: string | null;
  /** Omitted → the Project's registered domain. `null` → no `origin` header. */
  origin?: string | null;
  /** Omitted → the Reviewer token. `null` → no `x-reviewer-token` header. */
  reviewerToken?: string | null;
  body?: BodyInit;
  /** Merged last, so a test can override or add a header. */
  headers?: Record<string, string>;
};

export function widgetRequest(url: string, init: WidgetRequestInit = {}) {
  const {
    method = "GET",
    apiKey = PROJECT_PUBLIC_ID,
    origin = ALLOWED_ORIGIN,
    reviewerToken = REVIEWER_TOKEN,
    body,
    headers: extraHeaders,
  } = init;

  const headers = new Headers();
  if (apiKey) headers.set("x-api-key", apiKey);
  if (origin) headers.set("origin", origin);
  if (reviewerToken) headers.set("x-reviewer-token", reviewerToken);
  for (const [name, value] of Object.entries(extraHeaders ?? {})) {
    headers.set(name, value);
  }

  return new NextRequest(url, { method, headers, body });
}

type FeedbackFormInit = {
  /** Omitted → a valid payload. `null` → no `data` field at all. */
  data?: unknown;
  /** Passed through untouched, so a test can send invalid JSON. */
  rawData?: string;
  screenshot?: File;
  /** A non-file value under the `screenshot` field. */
  rawScreenshot?: string;
};

export const validFeedbackPayload = {
  comment: "The submit button does nothing",
  pageUrl: "https://client.test/checkout",
  selector: "#submit",
  clickX: 12,
  clickY: 34,
};

export function feedbackFormData(init: FeedbackFormInit = {}) {
  const {
    data = validFeedbackPayload,
    rawData,
    screenshot,
    rawScreenshot,
  } = init;
  const formData = new FormData();

  if (rawData !== undefined) {
    formData.set("data", rawData);
  } else if (data !== null) {
    formData.set("data", JSON.stringify(data));
  }

  if (screenshot) formData.set("screenshot", screenshot);
  if (rawScreenshot !== undefined) formData.set("screenshot", rawScreenshot);

  return formData;
}

export function screenshotFile(
  type = "image/png",
  bytes = 8,
  name = "shot.png",
) {
  return new File([new Uint8Array(bytes)], name, { type });
}
