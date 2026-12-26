/**
 * Shared doubles for the review API route tests, modelled on the widget ones.
 * The read, Reviewer claim, Feedback create and Feedback edit and delete route
 * tests drive the same database, storage and Inngest fakes through the same
 * defaults.
 *
 * Only the database client and the external modules (storage, Inngest) are
 * faked. The database fake keeps its rows in `reviewApiTables` and answers
 * `findFirst` and `findMany` by matching the scalar fields of `where` and
 * picking the fields of `select`, so the
 * Share link and Reviewer secret hashing run for real: a request carrying the
 * wrong secret finds nothing, as it would against Postgres.
 *
 * Test-only module: nothing under `src/` imports it at runtime.
 */

import { rateLimitRow } from "@/server/rate-limit/rate-limit-test-doubles";
import crypto from "crypto";
import { NextRequest } from "next/server";
import { vi } from "vitest";

export const ORGANIZATION_ID = "organization_1";
export const ORGANIZATION_NAME = "Northwind Studio";
export const PROJECT_ID = "project_1";
export const VIDEO_ID = "video_1";
export const VIDEO_TITLE = "Spring campaign, cut 2";
export const SHARE_LINK_SECRET = "share_link_secret_characterization";
export const REVIEWER_ID = "reviewer_1";
export const REVIEWER_NAME = "Surprising Cat";
export const REVIEWER_SECRET = "reviewer_secret_characterization";
export const OTHER_REVIEWER_ID = "reviewer_2";
export const OTHER_REVIEWER_NAME = "Patient Heron";
export const OTHER_REVIEWER_SECRET = "other_reviewer_secret_characterization";
export const FEEDBACK_ID = "feedback_1";
export const STORAGE_BUCKET = "review-assets";
export const VIDEO_FILE_KEY = `videos/${PROJECT_ID}/${VIDEO_ID}/source.mp4`;
export const VIDEO_POSTER_KEY = `videos/${PROJECT_ID}/${VIDEO_ID}/poster.jpg`;
export const SCREENSHOT_KEY = `feedback-screenshots/${PROJECT_ID}/shot.jpg`;
export const CREATED_AT = new Date("2026-01-02T03:04:05.000Z");

function sha256(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export const SHARE_LINK_SECRET_HASH = sha256(SHARE_LINK_SECRET);
export const REVIEWER_SECRET_HASH = sha256(REVIEWER_SECRET);
export const OTHER_REVIEWER_SECRET_HASH = sha256(OTHER_REVIEWER_SECRET);

/** The URL the storage double signs for a key, carrying the expiry asked for. */
export function signedUrl(key: string, expiresIn = 3600) {
  return `https://storage.example.test/${key}?expiresIn=${expiresIn}`;
}

type Row = Record<string, unknown>;

/** A `ready` Video holding the known Share link, as the database stores it. */
export function videoRow(overrides: Row = {}): Row {
  return {
    id: VIDEO_ID,
    projectId: PROJECT_ID,
    title: VIDEO_TITLE,
    state: "ready",
    durationMs: 83_000,
    width: 1920,
    height: 1080,
    annotationsOpen: true,
    shareTokenHash: SHARE_LINK_SECRET_HASH,
    fileAsset: { key: VIDEO_FILE_KEY },
    posterAsset: { key: VIDEO_POSTER_KEY },
    project: {
      organizationId: ORGANIZATION_ID,
      organization: { name: ORGANIZATION_NAME },
      notifyReviewerOnReply: true,
      notifyReviewerOnResolved: true,
    },
    ...overrides,
  };
}

/** The Reviewer the known Reviewer secret belongs to, on the Video. */
export function reviewerRow(overrides: Row = {}): Row {
  return {
    id: REVIEWER_ID,
    projectId: PROJECT_ID,
    videoId: VIDEO_ID,
    name: REVIEWER_NAME,
    token: REVIEWER_SECRET_HASH,
    isActive: true,
    email: null,
    pendingEmail: null,
    pendingEmailRequestedAt: null,
    emailConfirmedAt: null,
    stoppedEmailFingerprints: [],
    // Read through the Reviewer by the "Replies by email" card.
    project: { notifyReviewerOnReply: true, notifyReviewerOnResolved: true },
    ...overrides,
  };
}

export function otherReviewerRow(overrides: Row = {}): Row {
  return reviewerRow({
    id: OTHER_REVIEWER_ID,
    name: OTHER_REVIEWER_NAME,
    token: OTHER_REVIEWER_SECRET_HASH,
    ...overrides,
  });
}

/** A video Feedback with a point at an instant and no Screenshot. */
export function feedbackRow(overrides: Row = {}): Row {
  return {
    id: FEEDBACK_ID,
    projectId: PROJECT_ID,
    videoId: VIDEO_ID,
    reviewerId: REVIEWER_ID,
    status: "new",
    description: "The logo jumps here",
    pageUrl: null,
    clickX: null,
    clickY: null,
    selector: null,
    metadata: null,
    createdAt: CREATED_AT,
    startMs: 83_000 / 2,
    endMs: null,
    frameX: 0.25,
    frameY: 0.5,
    frameWidth: null,
    frameHeight: null,
    screenshotId: null,
    screenshot: null,
    reviewer: { id: REVIEWER_ID, name: REVIEWER_NAME },
    project: { organizationId: ORGANIZATION_ID },
    assigneeId: "member_1",
    // Triaged: no answer to a Reviewer may carry the team's fields.
    priority: 4,
    dueDate: new Date("2026-12-11T00:00:00.000Z"),
    labels: [{ label: { id: "label_1", name: "Bug" } }],
    ...overrides,
  };
}

/** The rows the database fake answers from. Reset before every test. */
export const reviewApiTables: {
  videos: Row[];
  reviewers: Row[];
  feedbacks: Row[];
  assets: Row[];
  activityEntries: Row[];
  comments: Row[];
  attachments: Row[];
} = {
  videos: [],
  reviewers: [],
  feedbacks: [],
  assets: [],
  activityEntries: [],
  comments: [],
  attachments: [],
};

/**
 * A Comment under the known Feedback, as `reviewerReplySelect` reads it: a
 * Reply by the Feedback's Reviewer unless overridden.
 */
export function commentRow(overrides: Row = {}): Row {
  return {
    id: "comment_1",
    feedbackId: FEEDBACK_ID,
    visibility: "reviewer",
    body: "Is it on the intro too?",
    createdAt: CREATED_AT,
    authorKind: "reviewer",
    authorName: REVIEWER_NAME,
    authorReviewerId: REVIEWER_ID,
    authorUser: null,
    authorReviewer: { name: REVIEWER_NAME },
    attachments: [],
    ...overrides,
  };
}

/**
 * A `ready` Attachment as a read selects it under its parent, nested on the
 * parent's row as the nested read returns it.
 */
export function readAttachmentRow(id: string, overrides: Row = {}): Row {
  return {
    id,
    organizationId: ORGANIZATION_ID,
    filename: "brief.pdf",
    contentType: "application/pdf",
    size: 120_000,
    state: "ready",
    feedbackId: null,
    commentId: null,
    comment: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };
}

// Scalar conditions only: a nested filter (`{ not: null }`, a relation) is not
// interpreted and always matches, which is enough for the review routes.
function matchesWhere(row: Row, where: Row = {}) {
  return Object.entries(where).every(([field, condition]) =>
    condition !== null && typeof condition === "object"
      ? true
      : row[field] === condition,
  );
}

type FindArgs = { where?: Row; select?: Row };

// The Comments of a Feedback, read from their own table with the nested
// `where` applied and oldest first, as the nested read asks.
function selectComments(feedbackId: unknown, args: FindArgs) {
  return reviewApiTables.comments
    .filter(
      (comment) =>
        comment.feedbackId === feedbackId && matchesWhere(comment, args.where),
    )
    .sort(
      (left, right) =>
        (left.createdAt as Date).getTime() -
        (right.createdAt as Date).getTime(),
    )
    .map((comment) => applySelect(comment, args.select));
}

// A selected relation is returned as the row stores it, not re-selected,
// except a Feedback's `comments`, read from the Comment table.
function applySelect(row: Row, select?: Row): Row {
  if (!select) return row;
  return Object.fromEntries(
    Object.entries(select).map(([field, args]) =>
      field === "comments" && typeof args === "object" && args !== null
        ? [field, selectComments(row.id, args as FindArgs)]
        : [field, row[field]],
    ),
  );
}

function findFirstIn(table: () => Row[]) {
  return vi.fn(async ({ where, select }: FindArgs = {}) => {
    const row = table().find((candidate) => matchesWhere(candidate, where));
    return row ? applySelect(row, select) : null;
  });
}

function findManyIn(table: () => Row[]) {
  return vi.fn(async ({ where, select }: FindArgs = {}) =>
    table()
      .filter((row) => matchesWhere(row, where))
      .map((row) => applySelect(row, select)),
  );
}

type CreateArgs = { data: Row; select?: Row };

// Inserts the row with the next sequential id, as Postgres would generate one.
function createIn(table: () => Row[], idPrefix: string) {
  return vi.fn(async ({ data, select }: CreateArgs) => {
    const row = { id: `${idPrefix}_${table().length + 1}`, ...data };
    table().push(row);
    return applySelect(row, select);
  });
}

// Fills the defaults Postgres would and resolves the `reviewer` and
// `screenshot` relations from their tables, so a `select` reads them back.
const createFeedback = vi.fn(async ({ data, select }: CreateArgs) => {
  const reviewer = reviewApiTables.reviewers.find(
    (row) => row.id === data.reviewerId,
  );
  const screenshot = reviewApiTables.assets.find(
    (row) => row.id === data.screenshotId,
  );
  const row: Row = {
    id: `feedback_${reviewApiTables.feedbacks.length + 1}`,
    status: "new",
    clickX: null,
    clickY: null,
    selector: null,
    metadata: null,
    createdAt: CREATED_AT,
    ...data,
    reviewer: reviewer ? { id: reviewer.id, name: reviewer.name } : null,
    screenshot: screenshot ? { key: screenshot.key } : null,
  };
  reviewApiTables.feedbacks.push(row);
  return applySelect(row, select);
});

type WriteArgs = { where: Row; data?: Row; select?: Row };

// Prisma's update and delete throw P2025 when no row matches; a plain Error
// stands in, since the review routes check existence before they write.
function findRowOrThrow(table: Row[], where: Row) {
  const row = table.find((candidate) => matchesWhere(candidate, where));
  if (!row) throw new Error("Record to update or delete does not exist.");
  return row;
}

function updateIn(table: () => Row[]) {
  return vi.fn(async ({ where, data, select }: WriteArgs) => {
    const row = findRowOrThrow(table(), where);
    Object.assign(row, data);
    return applySelect(row, select);
  });
}

function deleteIn(table: () => Row[]) {
  return vi.fn(async ({ where, select }: WriteArgs) => {
    const row = findRowOrThrow(table(), where);
    table().splice(table().indexOf(row), 1);
    return applySelect(row, select);
  });
}

// Matches scalar conditions only, like `findFirst`: Awaiting reply's
// `awaitingReplySince: null` guard is read as a plain equality.
function updateManyIn(table: () => Row[]) {
  return vi.fn(async ({ where, data }: WriteArgs) => {
    const rows = table().filter((row) =>
      Object.entries(where).every(([field, condition]) =>
        condition === null
          ? row[field] === null || row[field] === undefined
          : matchesWhere(row, { [field]: condition }),
      ),
    );
    for (const row of rows) Object.assign(row, data);
    return { count: rows.length };
  });
}

/** The time the Comment double stamps on a new Comment. */
export const COMMENT_CREATED_AT = new Date("2026-01-03T00:00:00.000Z");

const createComment = vi.fn(async ({ data, select }: CreateArgs) => {
  const row: Row = {
    id: `comment_${reviewApiTables.comments.length + 1}`,
    createdAt: COMMENT_CREATED_AT,
    ...data,
  };
  reviewApiTables.comments.push(row);
  return applySelect(row, select);
});

/** The Reviewer as the database holds it now. */
export function storedReviewer(id = REVIEWER_ID) {
  return reviewApiTables.reviewers.find((row) => row.id === id);
}

/** A `ready` Attachment of the Organization, its parent set by `overrides`. */
export function attachmentRow(
  id: string,
  assetId: string,
  overrides: Row = {},
): Row {
  return {
    id,
    organizationId: ORGANIZATION_ID,
    assetId,
    state: "ready",
    feedbackId: null,
    commentId: null,
    ...overrides,
  };
}

type AttachmentWhere = Row & {
  id?: string | { in: string[] };
  OR?: [{ feedback: { id: string } }, ...unknown[]];
};

// The reads of the Attachment table: those under one Feedback, directly or
// through its Comments, as freeing files asks; otherwise by the scalar fields
// of `where`, an `id: { in }` list included.
function matchesAttachment(row: Row, where: AttachmentWhere = {}) {
  const { id, OR, ...scalars } = where;
  if (OR) {
    const feedbackId = OR[0].feedback.id;
    const comment = reviewApiTables.comments.find(
      (candidate) => candidate.id === row.commentId,
    );
    return row.feedbackId === feedbackId || comment?.feedbackId === feedbackId;
  }
  if (id !== undefined) {
    const ids = typeof id === "string" ? [id] : id.in;
    if (!ids.includes(row.id as string)) return false;
  }
  return Object.entries(scalars).every(
    ([field, condition]) =>
      (row[field] ?? null) === condition ||
      (condition !== null && typeof condition === "object"),
  );
}

const findAttachments = vi.fn(
  async ({ where, select }: { where?: AttachmentWhere; select?: Row } = {}) =>
    reviewApiTables.attachments
      .filter((row) => matchesAttachment(row, where))
      .map((row) => applySelect(row, select)),
);

/** The bytes of the Organization's `ready` Attachments, as the storage check sums them. */
export const attachmentStorage = { readyBytes: 0 };

const attachmentTable = {
  findMany: findAttachments,
  findFirst: vi.fn(
    async ({ where, select }: { where?: AttachmentWhere; select?: Row }) => {
      const row = reviewApiTables.attachments.find((candidate) =>
        matchesAttachment(candidate, where),
      );
      return row ? applySelect(row, select) : null;
    },
  ),
  create: vi.fn(async ({ data, select }: CreateArgs) => {
    const row: Row = {
      id: `attachment_${reviewApiTables.attachments.length + 1}`,
      feedbackId: null,
      commentId: null,
      comment: null,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
      ...data,
    };
    reviewApiTables.attachments.push(row);
    return applySelect(row, select);
  }),
  // The asset a completion creates is not kept: only the state is read back.
  update: vi.fn(async ({ where, data, select }: WriteArgs) => {
    const row = findRowOrThrow(reviewApiTables.attachments, where);
    row.state = data?.state ?? row.state;
    return applySelect(row, select);
  }),
  updateMany: vi.fn(
    async ({ where, data }: { where: AttachmentWhere; data: Row }) => {
      const rows = reviewApiTables.attachments.filter((row) =>
        matchesAttachment(row, where),
      );
      for (const row of rows) Object.assign(row, data);
      return { count: rows.length };
    },
  ),
  delete: deleteIn(() => reviewApiTables.attachments),
  groupBy: vi.fn(async () => [
    { state: "ready", _sum: { size: attachmentStorage.readyBytes } },
  ]),
};

// Deleting a Feedback cascades its Comments and their Attachments, as the
// database does.
const deleteFeedbackRow = vi.fn(async ({ select, ...args }: WriteArgs) => {
  const row = await deleteIn(() => reviewApiTables.feedbacks)(args);
  const commentIds = reviewApiTables.comments
    .filter((comment) => comment.feedbackId === row.id)
    .map((comment) => comment.id);
  reviewApiTables.comments = reviewApiTables.comments.filter(
    (comment) => comment.feedbackId !== row.id,
  );
  reviewApiTables.attachments = reviewApiTables.attachments.filter(
    (attachment) =>
      attachment.feedbackId !== row.id &&
      !commentIds.includes(attachment.commentId),
  );
  return applySelect(row, select);
});

export const reviewApiPrisma = {
  video: { findFirst: findFirstIn(() => reviewApiTables.videos) },
  reviewer: {
    findFirst: findFirstIn(() => reviewApiTables.reviewers),
    findUnique: findFirstIn(() => reviewApiTables.reviewers),
    create: createIn(() => reviewApiTables.reviewers, "reviewer"),
    update: updateIn(() => reviewApiTables.reviewers),
    updateMany: updateManyIn(() => reviewApiTables.reviewers),
  },
  feedback: {
    findFirst: findFirstIn(() => reviewApiTables.feedbacks),
    findUnique: findFirstIn(() => reviewApiTables.feedbacks),
    findMany: findManyIn(() => reviewApiTables.feedbacks),
    count: vi.fn(),
    create: createFeedback,
    update: updateIn(() => reviewApiTables.feedbacks),
    updateMany: updateManyIn(() => reviewApiTables.feedbacks),
    delete: deleteFeedbackRow,
  },
  attachment: attachmentTable,
  comment: { create: createComment },
  asset: {
    findUnique: findFirstIn(() => reviewApiTables.assets),
    create: createIn(() => reviewApiTables.assets, "asset"),
    delete: deleteIn(() => reviewApiTables.assets),
    deleteMany: vi.fn(
      async ({ where }: { where: { id: { in: string[] } } }) => {
        const before = reviewApiTables.assets.length;
        reviewApiTables.assets = reviewApiTables.assets.filter(
          (row) => !where.id.in.includes(row.id as string),
        );
        return { count: before - reviewApiTables.assets.length };
      },
    ),
  },
  activityEntry: {
    create: createIn(() => reviewApiTables.activityEntries, "activity_entry"),
  },
  subscription: { findFirst: vi.fn() },
  webhookEventSnapshot: { deleteMany: vi.fn() },
  webhookDelivery: { updateMany: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
};

/** The storage backend `createStorage` hands out, for every provider. */
export const storageDouble = {
  put: vi.fn(),
  copy: vi.fn(),
  delete: vi.fn(),
  deleteMany: vi.fn(),
  head: vi.fn(),
  getSignedUrl: vi.fn(),
};

export const inngestSendDouble = vi.fn();

/**
 * Defaults that let a well-formed request reach its handler body: a `ready`
 * Video behind the known Share link with annotations open, its Reviewer, no
 * Feedback yet, a rate limit window with room left and a free Plan well under
 * its Feedback ceiling. Each test narrows from there.
 */
export function resetReviewApiDoubles() {
  vi.clearAllMocks();
  vi.stubEnv("STORAGE_BUCKET_NAME", STORAGE_BUCKET);
  // What the Stop link and confirmation secrets derive their keys from.
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");

  reviewApiTables.videos = [videoRow()];
  reviewApiTables.reviewers = [reviewerRow()];
  reviewApiTables.feedbacks = [];
  reviewApiTables.assets = [];
  reviewApiTables.activityEntries = [];
  reviewApiTables.comments = [];
  reviewApiTables.attachments = [];
  attachmentStorage.readyBytes = 0;

  reviewApiPrisma.subscription.findFirst.mockResolvedValue(null);
  reviewApiPrisma.feedback.count.mockResolvedValue(0);
  // The interactive form runs on the double itself.
  reviewApiPrisma.$transaction.mockImplementation(
    (run: (client: typeof reviewApiPrisma) => unknown) => run(reviewApiPrisma),
  );
  reviewApiPrisma.webhookEventSnapshot.deleteMany.mockResolvedValue({
    count: 0,
  });
  reviewApiPrisma.webhookDelivery.updateMany.mockResolvedValue({ count: 0 });
  allowRateLimit();

  storageDouble.getSignedUrl.mockImplementation(
    async ({ key }: { key: string }, expiresIn: number) =>
      signedUrl(key, expiresIn),
  );
  storageDouble.put.mockResolvedValue(undefined);
  storageDouble.delete.mockResolvedValue(undefined);
  storageDouble.deleteMany.mockResolvedValue({ errors: [] });
  inngestSendDouble.mockResolvedValue(undefined);

  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
}

export function allowRateLimit() {
  reviewApiPrisma.$queryRaw.mockResolvedValue(rateLimitRow(1, 0));
}

/**
 * Each limiter row reaches the count given for its key on its next charge,
 * 30 minutes into the window, and 1 otherwise. Returns the keys charged.
 */
export function countRateLimits(counts: Record<string, number>) {
  reviewApiPrisma.$queryRaw.mockImplementation(async (...call: unknown[]) =>
    rateLimitRow(counts[call[2] as string] ?? 1),
  );
  return () =>
    reviewApiPrisma.$queryRaw.mock.calls.map(
      (call: unknown[]) => call[2] as string,
    );
}

/** Pushes the counter past any review ceiling, 30 minutes into the window. */
export function blockRateLimit() {
  reviewApiPrisma.$queryRaw.mockResolvedValue(rateLimitRow(100_000));
}

/** `https://app.test/api/v1/review/{secret}{suffix}`, e.g. `/feedbacks`. */
export function reviewUrl(suffix = "", secret = SHARE_LINK_SECRET) {
  return `https://app.test/api/v1/review/${secret}${suffix}`;
}

/** The second argument of a review route handler. */
export function reviewRouteParams<Extra extends Record<string, string>>(
  extra: Extra = {} as Extra,
  secret = SHARE_LINK_SECRET,
) {
  return { params: Promise.resolve({ secret, ...extra }) };
}

/** A `POST` of the "Replies by email" card, e.g. `cancel`. */
export function emailCardRequest(
  action: string,
  reviewerSecret?: string | null,
) {
  return reviewRequest(reviewUrl(`/email/${action}`), {
    method: "POST",
    reviewerSecret,
  });
}

type ReviewRequestInit = {
  method?: string;
  /** Omitted → the known Reviewer secret. `null` → no `x-reviewer-token`. */
  reviewerSecret?: string | null;
  body?: BodyInit;
  /** Merged last, so a test can override or add a header. */
  headers?: Record<string, string>;
};

export function reviewRequest(url: string, init: ReviewRequestInit = {}) {
  const {
    method = "GET",
    reviewerSecret = REVIEWER_SECRET,
    body,
    headers: extraHeaders,
  } = init;

  const headers = new Headers();
  if (reviewerSecret) headers.set("x-reviewer-token", reviewerSecret);
  for (const [name, value] of Object.entries(extraHeaders ?? {})) {
    headers.set(name, value);
  }

  return new NextRequest(url, { method, headers, body });
}

/** The multipart body of a Feedback create: `data` as JSON, an optional file. */
export function feedbackFormData(
  data: unknown,
  screenshot?: File | string,
): FormData {
  const formData = new FormData();
  formData.set("data", typeof data === "string" ? data : JSON.stringify(data));
  if (screenshot !== undefined) formData.set("screenshot", screenshot);
  return formData;
}

export function screenshotFile(type = "image/jpeg", bytes = 8) {
  return new File([new Uint8Array(bytes)], "frame.jpg", { type });
}
