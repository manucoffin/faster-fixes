/**
 * Shared doubles for the API v2 tests, one level above the v1 doubles: the
 * tests hand a `Request` to the whole app, so the middlewares run too.
 *
 * Test-only module: nothing under `src/` imports it at runtime.
 */

import { createHash, hkdfSync, randomBytes } from "node:crypto";

import { type Mock, vi } from "vitest";

import { fingerprintReviewerEmail } from "@/app/_domains/project";
import type { SubscriptionPlanName } from "@/app/_domains/subscription";
import { encryptWithKey } from "@/utils/crypto/aes-gcm";

export const API_TOKEN = "ff_api_v2characterization";
export const LEGACY_API_TOKEN = "ff_agent_v2characterization";
export const API_TOKEN_ID = "token_1";
export const ORGANIZATION_ID = "organization_1";
export const PROJECT_ID = "project_1";
export const OTHER_PROJECT_ID = "project_2";

const BASE_URL = "https://app.test/api/v2";

export function tokenHashOf(rawToken: string) {
  return createHash("sha256").update(rawToken).digest("hex");
}

type ApiTokenRowOverrides = {
  expiresAt?: Date | null;
  /** Omitted → the token covers every Project. */
  chosenProjectIds?: string[];
};

/** The stored token, as the authentication lookup selects it. */
export function apiTokenRow(
  rawToken: string = API_TOKEN,
  { expiresAt = null, chosenProjectIds }: ApiTokenRowOverrides = {},
) {
  return {
    id: API_TOKEN_ID,
    name: "Release bot",
    scopes: ["feedbacks:read", "feedbacks:write"],
    tokenHash: tokenHashOf(rawToken),
    organizationId: ORGANIZATION_ID,
    createdAt: new Date("2026-12-01T09:30:00.000Z"),
    expiresAt,
    coversAllProjects: chosenProjectIds === undefined,
    projects: (chosenProjectIds ?? []).map((projectId) => ({ projectId })),
    organization: {
      projects: [
        { id: PROJECT_ID, publicId: "proj_public_1" },
        { id: OTHER_PROJECT_ID, publicId: "proj_public_2" },
      ],
    },
  };
}

/** Makes the database return `row` for the default token's hash. */
export function seedApiToken(row: ReturnType<typeof apiTokenRow>) {
  apiV2Prisma.agentToken.findFirst.mockImplementation(
    async ({ where }: { where: { tokenHash: string } }) =>
      where.tokenHash === row.tokenHash ? row : null,
  );
}

export const apiV2Prisma = {
  agentToken: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  activityEntry: { create: vi.fn(), createMany: vi.fn(), findMany: vi.fn() },
  user: { findMany: vi.fn(), findUnique: vi.fn() },
  attachment: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
    count: vi.fn(),
    groupBy: vi.fn(),
  },
  asset: { deleteMany: vi.fn(), findMany: vi.fn() },
  comment: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  feedback: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    updateManyAndReturn: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
  },
  reviewer: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  video: { findFirst: vi.fn(), findMany: vi.fn() },
  // No row: the Organization is on the Free Plan.
  subscription: { findFirst: vi.fn() },
  organization: { findUnique: vi.fn() },
  project: {
    count: vi.fn(),
    create: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  member: { count: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
  label: {
    create: vi.fn(),
    deleteMany: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  rateLimit: { findMany: vi.fn(), findUnique: vi.fn() },
  emailCeilingUnit: { count: vi.fn(), create: vi.fn() },
  apiIdempotencyKey: {
    deleteMany: vi.fn(),
    createMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  // The snapshot clearing a Project deletion runs in its transaction.
  webhookEventSnapshot: { deleteMany: vi.fn() },
  webhookDelivery: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  webhookAttempt: { count: vi.fn(), create: vi.fn() },
  webhookEndpoint: {
    count: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  webhookSigningSecret: {
    create: vi.fn(),
    deleteMany: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    updateMany: vi.fn(),
  },
  // The limiter's atomic upsert, the one raw query of the app.
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
};

type IdempotencyKeyRow = Record<string, unknown> & {
  tokenId: string;
  key: string;
  state: string;
  expiresAt: Date;
};

/**
 * The `Idempotency-Key` records the fake database holds. Seeded by the
 * store's own writes; a test may push or edit a row to stage a state.
 */
export const idempotencyKeyRows: IdempotencyKeyRow[] = [];

function findIdempotencyKeyRow(tokenId: string, key: string) {
  return idempotencyKeyRows.find(
    (row) => row.tokenId === tokenId && row.key === key,
  );
}

/** Stands in for the table with its unique (token, key). */
function fakeIdempotencyKeyTable() {
  idempotencyKeyRows.length = 0;
  const table = apiV2Prisma.apiIdempotencyKey;
  table.deleteMany.mockImplementation(
    async ({ where }: { where: Record<string, unknown> }) => {
      const before = idempotencyKeyRows.length;
      const kept = idempotencyKeyRows.filter((row) => !matches(row, where));
      idempotencyKeyRows.splice(0, before, ...kept);
      return { count: before - kept.length };
    },
  );
  table.createMany.mockImplementation(
    async ({ data }: { data: IdempotencyKeyRow }) => {
      if (findIdempotencyKeyRow(data.tokenId, data.key)) return { count: 0 };
      idempotencyKeyRows.push({
        responseStatus: null,
        responseHeaders: null,
        responseBody: null,
        ...data,
      });
      return { count: 1 };
    },
  );
  table.findUnique.mockImplementation(
    async ({
      where,
    }: {
      where: { tokenId_key: { tokenId: string; key: string } };
    }) =>
      findIdempotencyKeyRow(where.tokenId_key.tokenId, where.tokenId_key.key) ??
      null,
  );
  table.update.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { tokenId_key: { tokenId: string; key: string } };
      data: Record<string, unknown>;
    }) => {
      const row = findIdempotencyKeyRow(
        where.tokenId_key.tokenId,
        where.tokenId_key.key,
      );
      if (!row) throw new Error("Record to update not found.");
      Object.assign(row, data);
      return row;
    },
  );
}

/** A request budget counter, as the limiter's raw upsert returns it. */
function rateLimitRow(count: number, windowStartOffsetMs: number) {
  return [{ count, lastRequest: BigInt(Date.now() - windowStartOffsetMs) }];
}

/** The request about to be charged is the counter's `count`th of the window. */
export function allowRequestBudget(count = 1, windowStartOffsetMs = 0) {
  apiV2Prisma.$queryRaw.mockResolvedValue(
    rateLimitRow(count, windowStartOffsetMs),
  );
}

/** Pushes the counter past any Plan's budget, 30 minutes into the window. */
export function blockRequestBudget() {
  apiV2Prisma.$queryRaw.mockResolvedValue(rateLimitRow(100_000, 1_800_000));
}

/** The keys the request budget's raw upsert was charged to. */
export function chargedKeys() {
  return apiV2Prisma.$queryRaw.mock.calls.map((call: unknown[]) =>
    call
      .slice(1)
      .find((value) => typeof value === "string" && value.startsWith("v1:")),
  );
}

/** The request budget passes, the Invite email ceiling charged next does not. */
export function blockInviteEmailCeiling() {
  apiV2Prisma.$queryRaw
    .mockResolvedValueOnce(rateLimitRow(1, 0))
    .mockResolvedValueOnce(rateLimitRow(100_000, 1_800_000));
}

/** The events, sent through `inngestSend`, that ask for an Invite email. */
export function inviteEvents(inngestSend: Mock) {
  return inngestSend.mock.calls
    .map(([event]) => event as { name: string; data: unknown })
    .filter((event) => event.name.includes("invite"));
}

/**
 * Replaces `seedApiToken`'s row with one holding only `scopes`, covering every
 * Project unless `chosenProjectIds`.
 */
export function seedApiTokenScopes(
  scopes: string[],
  chosenProjectIds?: string[],
) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

/** The Organization's active subscription; `null` → the Free Plan. */
export function onPlan(plan: SubscriptionPlanName | null) {
  apiV2Prisma.subscription.findFirst.mockResolvedValue(
    plan === null
      ? null
      : {
          plan,
          status: "active",
          periodEnd: new Date("2099-01-01T00:00:00.000Z"),
        },
  );
}

/** The code of a problem response. */
export async function codeOf(response: Response) {
  return ((await response.json()) as { code: string }).code;
}

/**
 * Defaults that let a well-formed request reach its handler: the database
 * knows the token whose hash is asked for, and the `lastUsedAt` stamp
 * succeeds. Each test narrows from there.
 */
export function resetApiV2Doubles() {
  vi.clearAllMocks();
  // The idempotency store encrypts each answer under a key derived from it.
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  // The origin a Feedback's `dashboard_url` is built on.
  vi.stubEnv("BETTER_AUTH_URL", "https://app.test");

  apiV2Prisma.agentToken.findFirst.mockImplementation(
    async ({ where }: { where: { tokenHash: string } }) => {
      for (const rawToken of [API_TOKEN, LEGACY_API_TOKEN]) {
        if (where.tokenHash === tokenHashOf(rawToken)) {
          return apiTokenRow(rawToken);
        }
      }
      return null;
    },
  );
  // Fire-and-forget write: the middleware only calls `.catch` on it.
  apiV2Prisma.agentToken.update.mockResolvedValue(undefined);
  apiV2Prisma.feedback.findFirst.mockResolvedValue(null);
  apiV2Prisma.feedback.findMany.mockResolvedValue([]);
  apiV2Prisma.feedback.update.mockResolvedValue(undefined);
  apiV2Prisma.feedback.count.mockResolvedValue(0);
  apiV2Prisma.comment.findFirst.mockResolvedValue(null);
  apiV2Prisma.comment.findMany.mockResolvedValue([]);
  apiV2Prisma.reviewer.findMany.mockResolvedValue([]);
  apiV2Prisma.activityEntry.findMany.mockResolvedValue([]);
  apiV2Prisma.user.findMany.mockResolvedValue([]);
  apiV2Prisma.user.findUnique.mockResolvedValue(null);
  apiV2Prisma.agentToken.findMany.mockResolvedValue([]);
  apiV2Prisma.video.findFirst.mockResolvedValue(null);
  apiV2Prisma.video.findMany.mockResolvedValue([]);
  apiV2Prisma.subscription.findFirst.mockResolvedValue(null);
  apiV2Prisma.organization.findUnique.mockResolvedValue({
    id: ORGANIZATION_ID,
    name: "Acme Studio",
  });
  apiV2Prisma.project.count.mockResolvedValue(0);
  apiV2Prisma.project.findMany.mockResolvedValue([]);
  apiV2Prisma.project.findUnique.mockResolvedValue(null);
  apiV2Prisma.project.create.mockReset();
  apiV2Prisma.project.update.mockReset();
  apiV2Prisma.project.delete.mockReset();
  apiV2Prisma.asset.findMany.mockResolvedValue([]);
  apiV2Prisma.webhookEventSnapshot.deleteMany.mockResolvedValue({ count: 0 });
  apiV2Prisma.webhookDelivery.updateMany.mockResolvedValue({ count: 0 });
  fakeWebhookSigningSecretTable();
  fakeWebhookEndpointTable();
  fakeWebhookDeliveryTable();
  apiV2Prisma.member.count.mockResolvedValue(0);
  apiV2Prisma.member.findMany.mockResolvedValue([]);
  apiV2Prisma.rateLimit.findMany.mockResolvedValue([]);
  apiV2Prisma.rateLimit.findUnique.mockResolvedValue(null);
  apiV2Prisma.emailCeilingUnit.count.mockResolvedValue(0);
  allowRequestBudget();
  fakeIdempotencyKeyTable();
  fakeAttachmentTable();
  // Both forms: a list of queries, or an interactive callback run on the
  // same fake client.
  apiV2Prisma.$transaction.mockImplementation(
    async (
      operations: Promise<unknown>[] | ((tx: typeof apiV2Prisma) => unknown),
    ) =>
      typeof operations === "function"
        ? operations(apiV2Prisma)
        : Promise.all(operations),
  );
}

type ProjectRowOverrides = {
  createdAt?: string;
  /** Omitted → the creation instant. */
  updatedAt?: string;
  /** `null` → no stored Widget setting. */
  widgetEnabled?: boolean | null;
  extraOrigins?: string[];
  openOrigins?: string[];
};

/**
 * A stored Project, legacy key included, so a test proves the read leaves it
 * out.
 */
export function projectRow(
  id: string,
  {
    createdAt = "2026-09-14T08:00:00.000Z",
    updatedAt,
    widgetEnabled = true,
    extraOrigins = [],
    openOrigins = [],
  }: ProjectRowOverrides = {},
) {
  return {
    id,
    publicId: `proj_public_${id}`,
    name: `Project ${id}`,
    domain: `https://${id}.example.com`,
    extraOrigins,
    openOrigins,
    apiKeyHash: "legacy_key_hash",
    apiKeyLastFour: "a1b2",
    organizationId: ORGANIZATION_ID,
    sharedReview: true,
    notifyReviewerOnReply: true,
    notifyReviewerOnResolved: false,
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt ?? createdAt),
    widgetConfig: widgetEnabled === null ? null : { enabled: widgetEnabled },
  };
}

/**
 * Stands in for the Project table: the list through the keyset fake, the
 * single read by id.
 */
export function seedProjects(rows: ReturnType<typeof projectRow>[]) {
  apiV2Prisma.project.findMany.mockImplementation(fakeKeysetFindMany(rows));
  apiV2Prisma.project.findUnique.mockImplementation(
    async ({ where }: { where: { id: string } }) =>
      rows.find((row) => row.id === where.id) ?? null,
  );
}

type StoredProject = ReturnType<typeof projectRow>;

type NewProjectData = {
  name: string;
  domain: string;
  extraOrigins?: string[];
  openOrigins?: string[];
  publicId: string;
  sharedReview?: boolean;
  notifyReviewerOnReply?: boolean;
  notifyReviewerOnResolved?: boolean;
  widgetConfig: { create: { enabled?: boolean } };
};

type UpdatedProjectData = Partial<StoredProject> & {
  widgetConfig?: { upsert: { update: { enabled: boolean } } };
};

const PROJECT_WRITTEN_AT = "2026-12-15T10:00:00.000Z";

/** Changes `rows` as the database would, and answers a new Project, defaults included. */
export function fakeProjectTable(rows: StoredProject[] = []) {
  seedProjects(rows);
  apiV2Prisma.project.create.mockImplementation(
    async ({ data }: { data: NewProjectData }) => ({
      id: "project_new",
      publicId: data.publicId,
      name: data.name,
      domain: data.domain,
      extraOrigins: data.extraOrigins ?? [],
      openOrigins: data.openOrigins ?? [],
      sharedReview: data.sharedReview ?? true,
      notifyReviewerOnReply: data.notifyReviewerOnReply ?? true,
      notifyReviewerOnResolved: data.notifyReviewerOnResolved ?? false,
      createdAt: new Date(PROJECT_WRITTEN_AT),
      updatedAt: new Date(PROJECT_WRITTEN_AT),
      widgetConfig: { enabled: data.widgetConfig.create.enabled ?? true },
    }),
  );
  apiV2Prisma.project.update.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: string };
      data: UpdatedProjectData;
    }) => {
      const row = rows.find((candidate) => candidate.id === where.id);
      if (!row) throw new Error("Record to update not found.");
      const { widgetConfig, ...fields } = data;
      for (const [key, value] of Object.entries(
        fields as Record<string, unknown>,
      )) {
        if (value !== undefined) Object.assign(row, { [key]: value });
      }
      if (widgetConfig) row.widgetConfig = { ...widgetConfig.upsert.update };
      row.updatedAt = new Date(PROJECT_WRITTEN_AT);
      return row;
    },
  );
}

type ReviewerRowOverrides = {
  projectId?: string;
  createdVia?: "member" | "api" | "open_origin" | "video" | "import";
  email?: string | null;
  isActive?: boolean;
  /** `false` → a Reviewer created before the token was stored encrypted. */
  withEncryptedToken?: boolean;
  /** Whether `email` used the Stop link. */
  emailsStopped?: boolean;
  /** An address the Reviewer typed on the card and has not confirmed. */
  pendingEmail?: string | null;
  /** When the Reviewer confirmed `email` themself; `null` → set by the team. */
  emailConfirmedAt?: string | null;
  createdAt?: string;
  /** Omitted → the creation instant. */
  updatedAt?: string;
};

/**
 * A Reviewer token stored the way the Reviewer services store it (ADR-0040),
 * so the read rebuilds a real link from it.
 */
function storedReviewerToken() {
  const raw = randomBytes(24).toString("hex");
  const key = Buffer.from(
    hkdfSync(
      "sha256",
      process.env.BETTER_AUTH_SECRET ?? "",
      "",
      "fasterfixes:reviewer-token",
      32,
    ),
  );
  return { raw, hash: tokenHashOf(raw), encrypted: encryptWithKey(raw, key) };
}

/**
 * A stored Reviewer with its Project and Video, token hash and fingerprints
 * included, so a test proves the read leaves them out. `rawToken` is the
 * token the link carries, kept on the row for the assertions only.
 */
export function reviewerRow(
  id: string,
  {
    projectId = PROJECT_ID,
    createdVia = "member",
    email = null,
    isActive = true,
    withEncryptedToken = true,
    emailsStopped = false,
    pendingEmail = null,
    emailConfirmedAt = null,
    createdAt = "2026-10-20T09:00:00.000Z",
    updatedAt,
  }: ReviewerRowOverrides = {},
) {
  const token = storedReviewerToken();
  const videoId = createdVia === "video" ? `video_of_${id}` : null;
  return {
    id,
    projectId,
    videoId,
    name: `Reviewer ${id}`,
    createdVia,
    token: token.hash,
    tokenEncrypted: withEncryptedToken ? token.encrypted : null,
    rawToken: token.raw,
    isActive,
    linkGeneration: `generation_${id}`,
    email,
    stoppedEmailFingerprints:
      emailsStopped && email ? [fingerprintReviewerEmail(email)] : [],
    pendingEmail,
    pendingEmailRequestedAt: pendingEmail ? new Date(createdAt) : null,
    emailConfirmedAt: emailConfirmedAt ? new Date(emailConfirmedAt) : null,
    invitedAt: null as Date | null,
    invitedLinkGeneration: null,
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt ?? createdAt),
    project: {
      id: projectId,
      name: `Project ${projectId}`,
      domain: `${projectId}.example.com`,
    },
    video: videoId ? { id: videoId, title: `Video of ${id}` } : null,
  };
}

/**
 * Stands in for the Reviewer table: the list through the keyset fake, the
 * single read by id among the given Projects.
 */
export function seedReviewers(rows: ReturnType<typeof reviewerRow>[]) {
  const findMany = fakeKeysetFindMany(rows);
  apiV2Prisma.reviewer.findMany.mockImplementation(findMany);
  apiV2Prisma.reviewer.findFirst.mockImplementation(
    async ({ where }: { where: Where }) =>
      (await findMany({ where, orderBy: [], take: 1 }))[0] ?? null,
  );
}

type StoredReviewerRow = ReturnType<typeof reviewerRow>;

/**
 * Stands in for the Reviewer table on a write: the rows the Reviewer services
 * create, look up by address or id, and claim an invite on, read back by the
 * same list and single read as `seedReviewers`. Seeds `rows` as stored.
 */
export function fakeReviewerTable(rows: StoredReviewerRow[] = []) {
  const stored = [...rows];
  seedReviewers(stored);
  apiV2Prisma.reviewer.findUnique.mockImplementation(
    async ({ where }: { where: { id: string } }) =>
      stored.find((row) => row.id === where.id) ?? null,
  );
  apiV2Prisma.reviewer.create.mockImplementation(
    async ({
      data,
    }: {
      data: Record<string, unknown> & { projectId: string };
    }) => {
      const at = new Date();
      const row: StoredReviewerRow = {
        ...reviewerRow(`reviewer_created_${stored.length + 1}`, {
          projectId: data.projectId,
        }),
        name: data.name as string,
        createdVia: data.createdVia as StoredReviewerRow["createdVia"],
        email: (data.email as string | null) ?? null,
        token: data.token as string,
        tokenEncrypted: data.tokenEncrypted as string,
        rawToken: "",
        createdAt: at,
        updatedAt: at,
      };
      stored.push(row);
      return row;
    },
  );
  // A write by id, the fields Prisma would leave alone left undefined.
  apiV2Prisma.reviewer.update.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: string };
      data: Record<string, unknown>;
    }) => {
      const row = stored.find((candidate) => candidate.id === where.id);
      if (!row) throw new Error("Record to update not found.");
      const written = Object.fromEntries(
        Object.entries(data).filter(([, value]) => value !== undefined),
      );
      Object.assign(row, written, { updatedAt: new Date() });
      return row;
    },
  );
  // The deletion by id: the row leaves the table, its Feedback with it.
  apiV2Prisma.reviewer.delete.mockImplementation(
    async ({ where }: { where: { id: string } }) => {
      const index = stored.findIndex((candidate) => candidate.id === where.id);
      if (index === -1) throw new Error("Record to delete does not exist.");
      return stored.splice(index, 1)[0];
    },
  );
  // The invite's conditional claim, by id: the tests stage the state it reads.
  apiV2Prisma.reviewer.updateMany.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: string };
      data: Partial<StoredReviewerRow>;
    }) => {
      const row = stored.find((candidate) => candidate.id === where.id);
      if (row) Object.assign(row, data);
      return { count: row ? 1 : 0 };
    },
  );
  return stored;
}

type CommentRowOverrides = {
  feedbackId?: string;
  visibility?: "internal" | "reviewer";
  createdAt?: string;
  /** Omitted → the creation instant. */
  updatedAt?: string;
  editedAt?: string | null;
  /** When the Reviewer notification carrying this Reply left. */
  notifiedAt?: string | null;
  author?: CommentRowAuthor;
};

/** Who wrote a Comment row, and whether the record behind them still exists. */
type CommentRowAuthor =
  | {
      kind: "user";
      id: string | null;
      name: string;
      isMember: boolean;
      clientName?: string;
    }
  | { kind: "reviewer"; id: string; name: string }
  | { kind: "api"; id: string | null; name: string };

/** A stored Comment, as the Comment read selects it. */
export function commentRow(
  id: string,
  {
    feedbackId = "feedback_1",
    visibility = "internal",
    createdAt = "2026-11-04T10:00:00.000Z",
    updatedAt,
    editedAt = null,
    notifiedAt = null,
    author = {
      kind: "user",
      id: "user_1",
      name: "Alex Martin",
      isMember: true,
    },
  }: CommentRowOverrides = {},
) {
  return {
    id,
    feedbackId,
    visibility,
    body: `Comment ${id}`,
    editedAt: editedAt === null ? null : new Date(editedAt),
    notifiedAt: notifiedAt === null ? null : new Date(notifiedAt),
    notificationPending: false,
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt ?? createdAt),
    authorKind: author.kind,
    // The copy kept at writing: what is shown once the record is gone.
    authorName: `${author.name} (kept)`,
    authorClientName:
      author.kind === "user" ? (author.clientName ?? null) : null,
    authorUserId: author.kind === "user" ? author.id : null,
    authorReviewerId: author.kind === "reviewer" ? author.id : null,
    authorTokenId: author.kind === "api" ? author.id : null,
    authorUser:
      author.kind === "user" && author.id
        ? {
            name: author.name,
            members: author.isMember ? [{ id: "member_1" }] : [],
          }
        : null,
    authorReviewer: author.kind === "reviewer" ? { name: author.name } : null,
    authorToken:
      author.kind === "api" && author.id ? { name: author.name } : null,
    // The ready Attachments of the Comment, as the read selects them.
    attachments: [] as Record<string, unknown>[],
  };
}

type ApiV2RequestInit = {
  method?: string;
  /** `null` sends no `Authorization` header at all. */
  token?: string | null;
  body?: unknown;
  /** Sent as-is, so a test can send unreadable JSON. */
  rawBody?: string;
  contentType?: string;
  headers?: Record<string, string>;
};

/** A request to `path` under `/api/v2`, authenticated by default. */
export function apiV2Request(path: string, init: ApiV2RequestInit = {}) {
  const { method = "GET", token = API_TOKEN, body, rawBody } = init;
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const payload =
    rawBody ?? (body === undefined ? undefined : JSON.stringify(body));
  if (payload !== undefined) {
    headers.set("Content-Type", init.contentType ?? "application/json");
  }

  return new Request(`${BASE_URL}${path}`, { method, headers, body: payload });
}

type Comparison = {
  lt?: unknown;
  lte?: unknown;
  gt?: unknown;
  in?: unknown[];
  not?: unknown;
  some?: Where;
};
type Where = Record<string, unknown> & { OR?: Where[]; AND?: Where[] };
type Direction = "asc" | "desc";
type Order = Direction | { sort: Direction; nulls: "first" | "last" };
type FindManyArgs = {
  where: Where;
  /** Omitted, with `take`, by a lookup that is not a list. */
  orderBy?: Record<string, Order>[];
  take?: number;
};

function comparable(value: unknown) {
  if (value instanceof Date) return value.getTime();
  return typeof value === "number" ? value : String(value);
}

function compare(a: unknown, b: unknown) {
  const left = comparable(a);
  const right = comparable(b);
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function matches(row: Record<string, unknown>, where: Where): boolean {
  return Object.entries(where).every(([key, condition]) => {
    if (key === "OR") {
      return (condition as Where[]).some((branch) => matches(row, branch));
    }
    if (key === "AND") {
      return (condition as Where[]).every((branch) => matches(row, branch));
    }
    const value = row[key] ?? null;
    if (condition === null) return value === null;
    if (condition instanceof Date || typeof condition !== "object") {
      return compare(value, condition) === 0;
    }
    const { lt, lte, gt, in: among, not, some } = condition as Comparison;
    if (some) {
      return (value as Record<string, unknown>[]).some((related) =>
        matches(related, some),
      );
    }
    if (not === null) return value !== null;
    if (not !== undefined) return value !== null && compare(value, not) !== 0;
    if (among) return among.includes(value);
    // A comparison never matches a null, as in SQL.
    if (value === null) return false;
    if (lt !== undefined && compare(value, lt) >= 0) return false;
    if (lte !== undefined && compare(value, lte) > 0) return false;
    if (gt !== undefined && compare(value, gt) <= 0) return false;
    return true;
  });
}

/** Two sort values in `order`, a null placed as `nulls` says. */
function compareInOrder(a: unknown, b: unknown, order: Order) {
  const { sort, nulls } =
    typeof order === "string"
      ? { sort: order, nulls: order === "asc" ? "last" : "first" }
      : order;
  const aNull = a === null || a === undefined;
  const bNull = b === null || b === undefined;
  if (aNull || bNull) {
    if (aNull && bNull) return 0;
    return aNull === (nulls === "last") ? 1 : -1;
  }
  const result = compare(a, b);
  return sort === "asc" ? result : -result;
}

/**
 * Stands in for Postgres on a list: applies the `where`, the `orderBy` and the
 * `take` the service sends, so the keyset condition itself is exercised.
 */
export function fakeKeysetFindMany(rows: Record<string, unknown>[]) {
  return async ({ where, orderBy = [], take }: FindManyArgs) =>
    rows
      .filter((row) => matches(row, where))
      .sort((a, b) => {
        for (const order of orderBy) {
          const [[key, direction]] = Object.entries(order) as [[string, Order]];
          const result = compareInOrder(a[key], b[key], direction);
          if (result !== 0) return result;
        }
        return 0;
      })
      .slice(0, take);
}

/** A stored Comment and the Project of its Feedback. */
type StoredCommentRow = ReturnType<typeof commentRow> & {
  projectId: string;
};

/**
 * The Comments the fake database holds, written by the Comment services.
 * A test seeds rows to stage a conversation.
 */
export const commentRows: StoredCommentRow[] = [];

type CommentWhere = {
  id?: string;
  feedbackId?: string;
  feedback?: { projectId: { in: string[] } };
};

/**
 * Stands in for the Comment table and for the Feedback a write is covered by:
 * `feedbackProjects` maps each stored Feedback to its Project, filtered by the
 * covered Projects the way Postgres would.
 */
export function fakeCommentTable(feedbackProjects: Record<string, string>) {
  commentRows.length = 0;
  let created = 0;

  apiV2Prisma.feedback.findFirst.mockImplementation(
    async ({
      where,
    }: {
      where: { id: string; projectId: { in: string[] } };
    }) => {
      const projectId = feedbackProjects[where.id];
      return projectId && where.projectId.in.includes(projectId)
        ? {
            id: where.id,
            reviewerId: "reviewer_1",
            project: { organizationId: ORGANIZATION_ID },
          }
        : null;
    },
  );
  // Read by Awaiting reply when a Reviewer's Reply is deleted.
  apiV2Prisma.feedback.findUnique.mockResolvedValue({
    awaitingReplySince: null,
    replyAnsweredAt: null,
  });
  apiV2Prisma.feedback.updateMany.mockResolvedValue({ count: 1 });

  const table = apiV2Prisma.comment;
  table.findFirst.mockImplementation(
    async ({ where }: { where: CommentWhere }) => {
      // A query with no id is the Awaiting reply recheck: no Reply left.
      const row = commentRows.find(
        (comment) =>
          where.id !== undefined &&
          comment.id === where.id &&
          (where.feedbackId === undefined ||
            comment.feedbackId === where.feedbackId) &&
          (where.feedback === undefined ||
            where.feedback.projectId.in.includes(comment.projectId)),
      );
      if (!row) return null;
      // The ready Attachments the services attached to it, after the seeded ones.
      const attached = attachmentRows
        .filter(
          (attachment) =>
            attachment.commentId === row.id && attachment.state === "ready",
        )
        .map((attachment) => ({
          ...attachment,
          comment: { feedbackId: row.feedbackId },
        }));
      return {
        ...row,
        attachments: [...row.attachments, ...attached],
        feedback: { project: { organizationId: ORGANIZATION_ID } },
      };
    },
  );
  table.create.mockImplementation(
    async ({ data }: { data: Record<string, string | boolean | null> }) => {
      created += 1;
      const now = new Date().toISOString();
      const id = `comment_new_${created}`;
      const feedbackId = data.feedbackId as string;
      const row: StoredCommentRow = {
        ...commentRow(id, {
          feedbackId,
          visibility: data.visibility as "internal" | "reviewer",
          createdAt: now,
          author:
            data.authorKind === "user"
              ? {
                  kind: "user",
                  id: data.authorUserId as string,
                  name: data.authorName as string,
                  isMember: true,
                }
              : {
                  kind: "api",
                  id: (data.authorTokenId as string | null) ?? null,
                  name: data.authorName as string,
                },
        }),
        body: data.body as string,
        authorName: data.authorName as string,
        notificationPending: data.notificationPending === true,
        projectId: feedbackProjects[feedbackId] ?? "",
      };
      commentRows.push(row);
      return { id, createdAt: row.createdAt };
    },
  );
  table.update.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: string };
      data: { body: string; editedAt: Date };
    }) => {
      const row = commentRows.find((comment) => comment.id === where.id);
      if (!row) throw new Error("Record to update not found.");
      Object.assign(row, data, { updatedAt: data.editedAt });
      return { id: row.id };
    },
  );
  table.deleteMany.mockImplementation(
    async ({ where }: { where: { id: string } }) => {
      const index = commentRows.findIndex((row) => row.id === where.id);
      if (index === -1) return { count: 0 };
      commentRows.splice(index, 1);
      return { count: 1 };
    },
  );
}

type StoredAttachmentRow = Record<string, unknown> & { id: string };

/** The Attachments the fake database holds, seeded by the services' writes. */
export const attachmentRows: StoredAttachmentRow[] = [];

/** The Assets created with an Attachment's completion. */
export const attachmentAssetRows: Record<string, unknown>[] = [];

/** Stores a ready Attachment the calling token uploaded, unless overridden. */
export function storeAttachment(
  id: string,
  overrides: Record<string, unknown> = {},
) {
  attachmentRows.push({
    id,
    organizationId: ORGANIZATION_ID,
    assetId: `asset_${id}`,
    filename: `${id}.pdf`,
    contentType: "application/pdf",
    size: 1200,
    state: "ready",
    feedbackId: null,
    commentId: null,
    comment: null,
    createdAt: new Date("2026-12-15T10:00:00.000Z"),
    updatedAt: new Date("2026-12-15T10:00:04.000Z"),
    uploaderKind: "api",
    uploaderTokenId: API_TOKEN_ID,
    uploaderUserId: null,
    uploaderReviewerId: null,
    ...overrides,
  });
}

type AttachmentParent =
  | { kind: "comment"; projectId: string; body?: string }
  | { kind: "feedback"; projectId: string }
  | { kind: "none" };

/** Stores `brief.pdf` under `parent`, uploaded by another token unless overridden. */
export function storeAttachmentOf(
  parent: AttachmentParent,
  overrides: Record<string, unknown> = {},
  id = "attachment_1",
) {
  storeAttachment(id, {
    filename: "brief.pdf",
    size: 182044,
    uploaderTokenId: "token_2",
    ...(parent.kind === "feedback" && {
      feedbackId: "feedback_1",
      feedback: { projectId: parent.projectId },
    }),
    ...(parent.kind === "comment" && {
      commentId: "comment_1",
      comment: {
        feedbackId: "feedback_1",
        body: parent.body ?? "See the log.",
        feedback: { projectId: parent.projectId },
      },
    }),
    ...overrides,
  });
}

/** An in-memory `attachment` table behind the Attachment services. */
function fakeAttachmentTable() {
  attachmentRows.length = 0;
  attachmentAssetRows.length = 0;
  apiV2Prisma.attachment.create.mockImplementation(
    async ({ data }: { data: Record<string, unknown> }) => {
      const at = new Date();
      const row = {
        id: `attachment_${attachmentRows.length + 1}`,
        feedbackId: null,
        commentId: null,
        comment: null,
        createdAt: at,
        updatedAt: at,
        ...data,
      };
      attachmentRows.push(row);
      return row;
    },
  );
  apiV2Prisma.attachment.findFirst.mockImplementation(
    async ({ where }: { where: Record<string, unknown> }) =>
      attachmentRows.find((row) => matches(row, where)) ?? null,
  );
  apiV2Prisma.attachment.findMany.mockImplementation(
    async ({ where }: { where: Record<string, unknown> }) =>
      attachmentRows.filter((row) => matches(row, where)),
  );
  apiV2Prisma.attachment.updateMany.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => {
      const rows = attachmentRows.filter((row) => matches(row, where));
      for (const row of rows) {
        Object.assign(row, data, { updatedAt: new Date() });
      }
      return { count: rows.length };
    },
  );
  apiV2Prisma.attachment.update.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: string };
      data: Record<string, unknown> & {
        asset?: { create: Record<string, unknown> };
      };
    }) => {
      const row = attachmentRows.find((stored) => stored.id === where.id);
      if (!row) throw new Error("Record to update not found.");
      const { asset, ...fields } = data;
      if (asset) attachmentAssetRows.push(asset.create);
      Object.assign(row, fields, { updatedAt: new Date() });
      return row;
    },
  );
  // The sizes per state, as Attachment storage sums them.
  apiV2Prisma.attachment.groupBy.mockImplementation(
    async ({ where }: { where: Record<string, unknown> }) => {
      const sums = new Map<unknown, number>();
      for (const row of attachmentRows.filter((stored) =>
        matches(stored, where),
      )) {
        sums.set(row.state, (sums.get(row.state) ?? 0) + Number(row.size));
      }
      return [...sums].map(([state, size]) => ({ state, _sum: { size } }));
    },
  );
  apiV2Prisma.attachment.deleteMany.mockImplementation(
    async ({ where }: { where: Record<string, unknown> }) => {
      const gone = attachmentRows.filter((row) => matches(row, where));
      for (const row of gone) {
        attachmentRows.splice(attachmentRows.indexOf(row), 1);
      }
      return { count: gone.length };
    },
  );
  apiV2Prisma.attachment.count.mockImplementation(
    async ({ where }: { where: Record<string, unknown> }) =>
      attachmentRows.filter((row) => matches(row, where)).length,
  );
  apiV2Prisma.asset.deleteMany.mockResolvedValue({ count: 0 });
  apiV2Prisma.attachment.delete.mockImplementation(
    async ({ where }: { where: { id: string } }) => {
      const index = attachmentRows.findIndex((row) => row.id === where.id);
      if (index === -1) throw new Error("Record to delete not found.");
      return attachmentRows.splice(index, 1)[0];
    },
  );
}

type FeedbackRowOverrides = {
  projectId?: string;
  status?: string;
  pageUrl?: string | null;
  videoId?: string | null;
  reviewerId?: string;
  createdAt?: string;
  /** Omitted → the creation instant. */
  updatedAt?: string;
  /** Omitted → not Awaiting reply. */
  awaitingReplySince?: string;
  /** Omitted → assigned to nobody. */
  assignee?: { id: string; name: string };
  /** The stored number, 1 low to 4 urgent. Omitted → no Priority. */
  priority?: number;
  /** As `YYYY-MM-DD`. Omitted → no due date. */
  dueDate?: string;
  /** Omitted → no Label. */
  labels?: { id: string; name: string }[];
};

/** A stored Feedback, as the list and read services select it. */
export function feedbackRow(
  id: string,
  {
    projectId = PROJECT_ID,
    status = "new",
    pageUrl = "https://client.test/settings",
    videoId = null,
    reviewerId = "reviewer_1",
    createdAt = "2026-11-04T09:00:00.000Z",
    updatedAt,
    awaitingReplySince,
    assignee,
    priority,
    dueDate,
    labels = [],
  }: FeedbackRowOverrides = {},
) {
  return {
    id,
    projectId,
    project: {
      id: projectId,
      name: projectId === PROJECT_ID ? "Marketing site" : "Shop",
    },
    status,
    description: `Feedback ${id}`,
    videoId,
    pageUrl,
    startMs: null,
    endMs: null,
    frameX: null,
    frameY: null,
    frameWidth: null,
    frameHeight: null,
    selector: null,
    clickX: null,
    clickY: null,
    viewportWidth: null,
    viewportHeight: null,
    browserName: null,
    browserVersion: null,
    os: null,
    screenshot: null,
    metadata: null,
    diagnosticTrail: null,
    customMetadata: null,
    reviewerId,
    reviewer: { id: reviewerId, name: "Dana", linkGeneration: "gen_1" },
    assigneeId: assignee?.id ?? null,
    assignee: assignee
      ? {
          id: assignee.id,
          user: { name: assignee.name, email: "member@example.test" },
        }
      : null,
    labels: labels.map((label) => ({ labelId: label.id, label })),
    priority: priority ?? null,
    dueDate: dueDate ? new Date(`${dueDate}T00:00:00.000Z`) : null,
    origin: videoId ? "video" : "widget",
    awaitingReplySince: awaitingReplySince
      ? new Date(awaitingReplySince)
      : null,
    video: null,
    recording: null,
    recordingId: null,
    recordingDurationMs: null,
    recordingFormatVersion: null,
    recordingForm: null,
    recordingSteps: null,
    recordingStepsVersion: null,
    attachments: [],
    transcript: null,
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt ?? createdAt),
  };
}

export function seedFeedbacks(rows: ReturnType<typeof feedbackRow>[]) {
  apiV2Prisma.feedback.findMany.mockImplementation(fakeKeysetFindMany(rows));
}

type VideoRowOverrides = {
  projectId?: string;
  state?: string;
  createdAt?: string;
  /** Omitted → the creation instant. */
  updatedAt?: string;
};

/** A stored Video, as the list service selects it. */
export function videoRow(
  id: string,
  {
    projectId = PROJECT_ID,
    state = "ready",
    createdAt = "2026-11-04T09:00:00.000Z",
    updatedAt,
  }: VideoRowOverrides = {},
) {
  return {
    id,
    projectId,
    state,
    project: {
      id: projectId,
      name: projectId === PROJECT_ID ? "Marketing site" : "Shop",
    },
    title: `Video ${id}`,
    filename: `${id}.mp4`,
    durationMs: 92000,
    width: 1920,
    height: 1080,
    annotationsOpen: true,
    _count: { feedback: 2 },
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt ?? createdAt),
  };
}

export function seedVideos(rows: ReturnType<typeof videoRow>[]) {
  apiV2Prisma.video.findMany.mockImplementation(fakeKeysetFindMany(rows));
}

type MemberRowOverrides = {
  organizationId?: string;
  role?: string;
  createdAt?: string;
  /** Omitted → the creation instant. */
  updatedAt?: string;
};

/** A stored Member and its User, as the list selects them. */
export function memberRow(
  id: string,
  {
    organizationId = ORGANIZATION_ID,
    role = "member",
    createdAt = "2026-11-04T09:00:00.000Z",
    updatedAt,
  }: MemberRowOverrides = {},
) {
  return {
    id,
    organizationId,
    userId: `user_${id}`,
    role,
    // The fake ignores `select`: the address and the photo are on the row so
    // that an answer holding them would show.
    user: {
      name: `Member ${id}`,
      email: `${id}@agency.test`,
      image: `https://avatars.test/${id}.png`,
    },
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt ?? createdAt),
  };
}

export function seedMembers(rows: ReturnType<typeof memberRow>[]) {
  apiV2Prisma.member.findMany.mockImplementation(fakeKeysetFindMany(rows));
}

/** A stored Label of the default Organization unless said otherwise. */
export function labelRow(
  name: string,
  {
    id = `label_${name.toLowerCase()}`,
    color = "red",
    organizationId = ORGANIZATION_ID,
    createdAt = "2026-12-01T09:00:00.000Z",
    updatedAt = createdAt,
  }: {
    id?: string;
    color?: string;
    organizationId?: string;
    createdAt?: string;
    updatedAt?: string;
  } = {},
) {
  return {
    id,
    organizationId,
    name,
    normalizedName: name.toLowerCase(),
    color,
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt),
  };
}

type StoredLabelRow = ReturnType<typeof labelRow>;

/** The Labels the fake database holds, written by the Label services. */
export const labelRows: StoredLabelRow[] = [];

/** The Label's columns a service selected. */
function pickLabel(row: StoredLabelRow, select?: Record<string, boolean>) {
  if (!select) return { ...row };
  return Object.fromEntries(
    Object.keys(select).map((key) => [key, row[key as keyof StoredLabelRow]]),
  );
}

/**
 * Stands in for the Label table: reads filter `labelRows`, a list page goes
 * through the keyset fake, and writes change the rows in place.
 */
export function fakeLabelTable(rows: StoredLabelRow[] = []) {
  labelRows.splice(0, labelRows.length, ...rows);
  let created = 0;

  apiV2Prisma.label.findMany.mockImplementation(
    async (args: {
      where: Record<string, unknown>;
      orderBy?: Record<string, "asc" | "desc">[];
      take?: number;
      select?: Record<string, boolean>;
    }) => {
      if (args.orderBy && args.take !== undefined) {
        const page = await fakeKeysetFindMany(labelRows)({
          where: args.where,
          orderBy: args.orderBy,
          take: args.take,
        });
        return page.map((row) => pickLabel(row as StoredLabelRow, args.select));
      }
      return labelRows
        .filter((row) => matches(row, args.where))
        .map((row) => pickLabel(row, args.select));
    },
  );
  apiV2Prisma.label.findFirst.mockImplementation(
    async ({
      where,
      select,
    }: {
      where: Record<string, unknown>;
      select?: Record<string, boolean>;
    }) => {
      const row = labelRows.find((label) => matches(label, where));
      return row ? pickLabel(row, select) : null;
    },
  );
  apiV2Prisma.label.findUnique.mockImplementation(
    async ({
      where,
      select,
    }: {
      where: { id: string };
      select?: Record<string, boolean>;
    }) => {
      const row = labelRows.find((label) => label.id === where.id);
      return row ? pickLabel(row, select) : null;
    },
  );
  apiV2Prisma.label.create.mockImplementation(
    async ({
      data,
      select,
    }: {
      data: Omit<StoredLabelRow, "id" | "createdAt" | "updatedAt">;
      select?: Record<string, boolean>;
    }) => {
      created += 1;
      const row = labelRow(data.name, {
        ...data,
        id: `label_new_${created}`,
        createdAt: "2026-12-16T10:00:00.000Z",
      });
      labelRows.push(row);
      return pickLabel(row, select);
    },
  );
  apiV2Prisma.label.update.mockImplementation(
    async ({
      where,
      data,
      select,
    }: {
      where: { id: string };
      data: Partial<StoredLabelRow>;
      select?: Record<string, boolean>;
    }) => {
      const row = labelRows.find((label) => label.id === where.id);
      if (!row) throw new Error("Record to update not found.");
      Object.assign(row, data, {
        updatedAt: new Date("2026-12-16T11:00:00.000Z"),
      });
      return pickLabel(row, select);
    },
  );
  apiV2Prisma.label.deleteMany.mockImplementation(
    async ({ where }: { where: { id: string } }) => {
      const index = labelRows.findIndex((label) => label.id === where.id);
      if (index === -1) return { count: 0 };
      labelRows.splice(index, 1);
      return { count: 1 };
    },
  );
}

/** A stored Webhook endpoint, as the webhook services select it. */
export function webhookEndpointRow(
  id: string,
  {
    organizationId = ORGANIZATION_ID,
    payloadVersion = 2,
    projects = null,
    disabledAt = null,
    disabledCause = null,
    failingSince = null,
    createdAt = "2026-12-01T09:00:00.000Z",
    updatedAt = createdAt,
  }: {
    organizationId?: string;
    payloadVersion?: number;
    /** `null` → every Project; otherwise the chosen Projects. */
    projects?: { id: string; name: string }[] | null;
    disabledAt?: string | null;
    disabledCause?: string | null;
    failingSince?: string | null;
    createdAt?: string;
    updatedAt?: string;
  } = {},
) {
  return {
    id,
    organizationId,
    url: `https://hooks.example.com/${id}`,
    description: null as string | null,
    eventTypes: ["feedback.created", "comment.created"],
    coversAllProjects: projects === null,
    payloadVersion,
    disabledAt: disabledAt ? new Date(disabledAt) : null,
    disabledCause,
    disabledById: null as string | null,
    disabledBy: null as { id: string; name: string } | null,
    disabledByTokenId: null as string | null,
    disabledByTokenName: null as string | null,
    failingSince: failingSince ? new Date(failingSince) : null,
    failureEmailSent: false,
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt),
    projects: (projects ?? []).map((project) => ({ project })),
  };
}

/**
 * Stands in for the Webhook endpoint table: a read by id finds the row, a
 * list page goes through the keyset fake.
 */
export function fakeWebhookEndpointTable(
  rows: ReturnType<typeof webhookEndpointRow>[] = [],
) {
  apiV2Prisma.webhookEndpoint.findUnique.mockImplementation(
    async ({ where }: { where: { id: string } }) =>
      rows.find((row) => row.id === where.id) ?? null,
  );
  apiV2Prisma.webhookEndpoint.findMany.mockImplementation(
    fakeKeysetFindMany(rows),
  );
  apiV2Prisma.webhookEndpoint.count.mockImplementation(
    async ({ where }: { where: { organizationId: string } }) =>
      rows.filter((row) => row.organizationId === where.organizationId).length,
  );
  apiV2Prisma.webhookEndpoint.create.mockImplementation(
    async ({ data }: { data: NewWebhookEndpointData }) => {
      const row = {
        ...webhookEndpointRow(`endpoint_new_${rows.length + 1}`, {
          organizationId: data.organizationId,
          payloadVersion: data.payloadVersion,
          projects: data.coversAllProjects
            ? null
            : data.projects.create.map(({ projectId }) => ({
                id: projectId,
                name: "Project",
              })),
          createdAt: data.createdAt.toISOString(),
        }),
        url: data.url,
        description: data.description,
        eventTypes: data.eventTypes,
      };
      rows.push(row);
      return row;
    },
  );
  apiV2Prisma.webhookEndpoint.update.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: string };
      data: UpdatedWebhookEndpointData;
    }) => {
      const row = rows.find((candidate) => candidate.id === where.id);
      if (!row) throw new Error(`No Webhook endpoint ${where.id}.`);
      const { projects, ...fields } = data;
      Object.assign(row, fields, { updatedAt: new Date() });
      if (projects) {
        row.projects = projects.create.map(({ projectId }) => ({
          project: { id: projectId, name: "Project" },
        }));
      }
      return row;
    },
  );
  apiV2Prisma.webhookEndpoint.delete.mockImplementation(
    async ({ where }: { where: { id: string } }) => {
      const index = rows.findIndex((row) => row.id === where.id);
      if (index === -1) throw new Error(`No Webhook endpoint ${where.id}.`);
      return rows.splice(index, 1)[0];
    },
  );
}

/** What the webhook store writes to edit an endpoint. */
type UpdatedWebhookEndpointData = {
  url?: string;
  description?: string | null;
  eventTypes?: string[];
  coversAllProjects?: boolean;
  projects?: { create: { projectId: string }[] };
  disabledAt?: Date | null;
  disabledCause?: string | null;
  disabledById?: string | null;
  disabledByTokenId?: string | null;
  disabledByTokenName?: string | null;
  failingSince?: Date | null;
  failureEmailSent?: boolean;
};

/** What the webhook store writes to create an endpoint. */
type NewWebhookEndpointData = {
  organizationId: string;
  url: string;
  description: string | null;
  eventTypes: string[];
  coversAllProjects: boolean;
  payloadVersion: number;
  createdById: string | null;
  createdAt: Date;
  projects: { create: { projectId: string }[] };
  signingSecrets: { create: { secretEncrypted: string; createdAt: Date } };
};

/** A stored Signing secret, `expiresAt` null for the current one. */
export type WebhookSigningSecretRow = {
  id: string;
  endpointId: string;
  secretEncrypted: string;
  createdAt: Date;
  expiresAt: Date | null;
};

/**
 * Stands in for the Signing secret table: reads filter by endpoint, a
 * rotation and an expiry write to `rows`.
 */
export function fakeWebhookSigningSecretTable(
  rows: WebhookSigningSecretRow[] = [],
) {
  type Where = { endpointId: string; id?: string | { in: string[] } };
  const matches = (row: WebhookSigningSecretRow, where: Where) =>
    row.endpointId === where.endpointId &&
    (where.id === undefined ||
      (typeof where.id === "string"
        ? row.id === where.id
        : where.id.in.includes(row.id)));

  apiV2Prisma.webhookSigningSecret.findMany.mockImplementation(
    async ({ where }: { where: Where }) =>
      rows.filter((row) => matches(row, where)),
  );
  apiV2Prisma.webhookSigningSecret.findFirst.mockImplementation(
    async ({ where }: { where: Where & { expiresAt?: null } }) =>
      rows
        .filter(
          (row) =>
            matches(row, where) &&
            (where.expiresAt !== null || row.expiresAt === null),
        )
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ??
      null,
  );
  apiV2Prisma.webhookSigningSecret.deleteMany.mockImplementation(
    async ({ where }: { where: Where }) => {
      const kept = rows.filter((row) => !matches(row, where));
      const count = rows.length - kept.length;
      rows.splice(0, rows.length, ...kept);
      return { count };
    },
  );
  apiV2Prisma.webhookSigningSecret.updateMany.mockImplementation(
    async ({ where, data }: { where: Where; data: { expiresAt: Date } }) => {
      const updated = rows.filter((row) => matches(row, where));
      for (const row of updated) row.expiresAt = data.expiresAt;
      return { count: updated.length };
    },
  );
  apiV2Prisma.webhookSigningSecret.create.mockImplementation(
    async ({
      data,
    }: {
      data: { endpointId: string; secretEncrypted: string; createdAt: Date };
    }) => {
      const row = {
        id: `secret_new_${rows.length + 1}`,
        ...data,
        expiresAt: null,
      };
      rows.push(row);
      return row;
    },
  );
}

type WebhookAttemptRow = {
  id: string;
  attemptedAt: Date;
  durationMs: number | null;
  responseStatus: number | null;
  failureReason: string | null;
  responseBody: string | null;
  requestHeaders: Record<string, string>;
  isManual: boolean;
};

/**
 * A stored Delivery with its Webhook event, snapshots and Attempts, already
 * in the shape the Delivery log selects.
 */
export function webhookDeliveryRow(
  id: string,
  {
    endpointId,
    payloadVersion = 2,
    status = "succeeded",
    isTest = false,
    type = "feedback.created",
    snapshots = { [payloadVersion]: { id: `evt_${id}`, type } },
    stopReason = null,
    nextAttemptAt = null,
    completedAt = null,
    createdAt = "2026-12-03T09:00:00.000Z",
    attempts = [],
  }: {
    endpointId: string;
    payloadVersion?: number;
    status?: string;
    isTest?: boolean;
    type?: string;
    /** The body of each Payload version, by version; a removed one is absent. */
    snapshots?: Record<number, unknown>;
    stopReason?: string | null;
    nextAttemptAt?: string | null;
    completedAt?: string | null;
    createdAt?: string;
    attempts?: WebhookAttemptRow[];
  },
) {
  return {
    id,
    endpointId,
    status,
    isTest,
    stopReason,
    nextAttemptAt: nextAttemptAt ? new Date(nextAttemptAt) : null,
    completedAt: completedAt ? new Date(completedAt) : null,
    createdAt: new Date(createdAt),
    endpoint: { payloadVersion },
    webhookEvent: {
      id: `event_${id}`,
      // A test event is told by its prefix.
      publicId: isTest ? `evt_test_${id}` : `evt_${id}`,
      type,
      snapshots: Object.entries(snapshots).map(([version, payload]) => ({
        payloadVersion: Number(version),
        payload,
      })),
      feedbackId: isTest ? null : "feedback_1",
      projectId: isTest ? null : PROJECT_ID,
    },
    _count: { attempts: attempts.length },
    attempts,
  };
}

type WebhookDeliveryRow = ReturnType<typeof webhookDeliveryRow>;

/** What the test event store writes: one test Delivery with its event. */
type NewTestWebhookDeliveryData = {
  isTest: boolean;
  endpoint: { connect: { id: string } };
  webhookEvent: {
    create: {
      publicId: string;
      type: string;
      createdAt: Date;
      snapshots: { create: { payloadVersion: number; payload: unknown } };
    };
  };
};

/**
 * Stands in for the Delivery and Attempt tables: a list page goes through the
 * keyset fake, the log reads a row by id within its endpoint, and an Attempt
 * reads it with `endpoints` and `signingSecrets` as they are, then records
 * into `rows`. A test event adds a `pending` row.
 */
export function fakeWebhookDeliveryTable(
  rows: WebhookDeliveryRow[] = [],
  {
    endpoints = [],
    signingSecrets = [],
  }: {
    endpoints?: ReturnType<typeof webhookEndpointRow>[];
    signingSecrets?: WebhookSigningSecretRow[];
  } = {},
) {
  const rowOf = (id: string) => {
    const row = rows.find((candidate) => candidate.id === id);
    if (!row) throw new Error(`No Delivery ${id}.`);
    return row;
  };

  apiV2Prisma.webhookDelivery.findMany.mockImplementation(
    fakeKeysetFindMany(rows),
  );
  apiV2Prisma.webhookDelivery.findFirst.mockImplementation(
    async ({ where }: { where: { id: string; endpointId: string } }) =>
      rows.find(
        (row) => row.id === where.id && row.endpointId === where.endpointId,
      ) ?? null,
  );
  apiV2Prisma.webhookDelivery.findUnique.mockImplementation(
    async ({ where }: { where: { id: string } }) => {
      const row = rows.find((candidate) => candidate.id === where.id);
      const endpoint = endpoints.find(({ id }) => id === row?.endpointId);
      if (!row || !endpoint) return null;
      const { type: _type, ...webhookEvent } = row.webhookEvent;
      return {
        id: row.id,
        status: row.status,
        isTest: row.isTest,
        nextAttemptAt: row.nextAttemptAt,
        webhookEvent,
        endpoint: {
          id: endpoint.id,
          url: endpoint.url,
          payloadVersion: endpoint.payloadVersion,
          disabledAt: endpoint.disabledAt,
          failingSince: endpoint.failingSince,
          failureEmailSent: endpoint.failureEmailSent,
          signingSecrets: signingSecrets.filter(
            ({ endpointId }) => endpointId === endpoint.id,
          ),
        },
      };
    },
  );
  apiV2Prisma.webhookDelivery.create.mockImplementation(
    async ({ data }: { data: NewTestWebhookDeliveryData }) => {
      const event = data.webhookEvent.create;
      const { payloadVersion, payload } = event.snapshots.create;
      const row = webhookDeliveryRow(`delivery_new_${rows.length + 1}`, {
        endpointId: data.endpoint.connect.id,
        payloadVersion,
        status: "pending",
        isTest: data.isTest,
        type: event.type,
        snapshots: { [payloadVersion]: payload },
        createdAt: event.createdAt.toISOString(),
      });
      row.webhookEvent.publicId = event.publicId;
      rows.push(row);
      return { id: row.id };
    },
  );
  apiV2Prisma.webhookDelivery.update.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: string };
      data: Partial<
        Pick<
          WebhookDeliveryRow,
          "status" | "nextAttemptAt" | "completedAt" | "stopReason"
        >
      >;
    }) => {
      const row = rowOf(where.id);
      Object.assign(row, data);
      return { endpointId: row.endpointId };
    },
  );
  apiV2Prisma.webhookAttempt.count.mockImplementation(
    async ({ where }: { where: { deliveryId: string; isManual: false } }) =>
      rowOf(where.deliveryId).attempts.filter(({ isManual }) => !isManual)
        .length,
  );
  apiV2Prisma.webhookAttempt.create.mockImplementation(
    async ({
      data: { deliveryId, ...attempt },
    }: {
      data: Omit<WebhookAttemptRow, "id"> & { deliveryId: string };
    }) => {
      const row = rowOf(deliveryId);
      const created = {
        id: `attempt_new_${row.attempts.length + 1}`,
        ...attempt,
      };
      row.attempts.push(created);
      row._count.attempts = row.attempts.length;
      return created;
    },
  );
}

/** Who made the change an Activity entry records, as stored. */
type ActivityRowActor =
  | {
      kind: "user";
      userId: string | null;
      name: string;
      clientName?: string;
    }
  | { kind: "reviewer"; reviewerId: string | null; name: string }
  | { kind: "api"; tokenId: string | null; name: string }
  | { kind: "tracker"; tracker: string; name: string }
  | { kind: "system"; name: string };

type ActivityRowOverrides = {
  type?: string;
  data?: Record<string, unknown>;
  feedbackId?: string;
  projectId?: string;
  createdAt?: string;
  actor?: ActivityRowActor;
};

/** A stored Activity entry, with the Project of its Feedback. */
export function activityEntryRow(
  id: string,
  {
    type = "feedback.description_edited",
    data = {},
    feedbackId = "feedback_1",
    projectId = PROJECT_ID,
    createdAt = "2026-11-04T10:00:00.000Z",
    actor = { kind: "user", userId: "user_1", name: "Alex Martin (kept)" },
  }: ActivityRowOverrides = {},
) {
  return {
    id,
    feedbackId,
    type,
    data,
    createdAt: new Date(createdAt),
    actorKind: actor.kind,
    actorUserId: actor.kind === "user" ? actor.userId : null,
    actorReviewerId: actor.kind === "reviewer" ? actor.reviewerId : null,
    actorTokenId: actor.kind === "api" ? actor.tokenId : null,
    actorTracker: actor.kind === "tracker" ? actor.tracker : null,
    actorName: actor.name,
    actorClientName: actor.kind === "user" ? (actor.clientName ?? null) : null,
    feedback: {
      projectId,
      project: { id: projectId, name: `Project ${projectId}` },
    },
  };
}

/** A User as it is now, and their Member id in the Organization if any. */
type StoredUser = { id: string; name: string; memberId: string | null };

type ActivityTable = {
  entries: ReturnType<typeof activityEntryRow>[];
  /** Each stored Feedback and its Project, besides those of `entries`. */
  feedbacks?: Record<string, string>;
  users?: StoredUser[];
  reviewers?: { id: string; name: string }[];
  tokens?: { id: string; name: string }[];
};

type ByIdWhere = { where: { id: { in: string[] } } };

/**
 * Stands in for Postgres on the Activity: the entries of the Feedback of the
 * covered Projects in the list's order, the covered Feedback among those
 * asked for, and the records they cite by id.
 */
export function fakeActivityTable({
  entries,
  feedbacks = {},
  users = [],
  reviewers = [],
  tokens = [],
}: ActivityTable) {
  apiV2Prisma.activityEntry.findMany.mockImplementation(
    async ({
      where: { feedback, ...where },
      ...rest
    }: FindManyArgs & {
      where: { feedback: { projectId: { in: string[] } } };
    }) =>
      fakeKeysetFindMany(
        entries.filter((row) =>
          feedback.projectId.in.includes(row.feedback.projectId),
        ),
      )({ where, ...rest }),
  );
  const feedbackProjects = {
    ...Object.fromEntries(
      entries.map((row) => [row.feedbackId, row.feedback.projectId]),
    ),
    ...feedbacks,
  };
  apiV2Prisma.feedback.findMany.mockImplementation(
    async ({
      where,
    }: {
      where: { id: { in: string[] }; projectId: { in: string[] } };
    }) =>
      where.id.in
        .filter((id) => {
          const projectId = feedbackProjects[id];
          return (
            projectId !== undefined && where.projectId.in.includes(projectId)
          );
        })
        .map((id) => ({ id })),
  );
  apiV2Prisma.user.findMany.mockImplementation(async ({ where }: ByIdWhere) =>
    users
      .filter(({ id }) => where.id.in.includes(id))
      .map(({ id, name, memberId }) => ({
        id,
        name,
        members: memberId ? [{ id: memberId }] : [],
      })),
  );
  apiV2Prisma.reviewer.findMany.mockImplementation(
    async ({ where }: ByIdWhere) =>
      reviewers.filter(({ id }) => where.id.in.includes(id)),
  );
  apiV2Prisma.agentToken.findMany.mockImplementation(
    async ({ where }: ByIdWhere) =>
      tokens.filter(({ id }) => where.id.in.includes(id)),
  );
}
