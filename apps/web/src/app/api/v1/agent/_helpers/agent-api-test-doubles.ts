/**
 * Shared doubles for the agent API route tests. They live here, next to the
 * routes they serve, so the `feedbacks` and status route tests drive the same
 * database, storage and Inngest fakes through the same defaults.
 *
 * Test-only module: nothing under `src/` imports it at runtime.
 */

import { rateLimitRow } from "@/server/rate-limit/rate-limit-test-doubles";
import crypto from "crypto";
import { NextRequest } from "next/server";
import { vi } from "vitest";

export const AGENT_TOKEN = "ff_agent_characterization";
export const API_TOKEN = "ff_api_characterization";
export const AGENT_TOKEN_ID = "token_1";
export const ORGANIZATION_ID = "organization_1";
export const PROJECT_ID = "project_1";
export const PROJECT_PUBLIC_ID = "proj_public_1";
/** A second Project of the token's Organization, for the coverage cases. */
export const OTHER_PROJECT_ID = "project_2";
export const REVIEWER_ID = "reviewer_1";
export const SIGNED_ASSET_URL = "https://assets.example.test/signed";
export const VIDEO_ID = "d4f0a2c1-7e3b-4b7a-9a1e-2c5f8e9d1b23";

export const ALL_AGENT_SCOPES = [
  "feedbacks:read",
  "feedbacks:create",
  "feedbacks:update_status",
];

function tokenHashOf(rawToken: string) {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

type AgentTokenRowOptions = {
  /** The secret the row was issued for. Defaults to an `ff_agent_` token. */
  rawToken?: string;
  expiresAt?: Date | null;
  /** Omitted → the token covers every Project of its Organization. */
  chosenProjectIds?: string[];
};

/** The stored API token, as the shared authentication lookup selects it. */
export function agentTokenRow(
  scopes: string[] = ALL_AGENT_SCOPES,
  {
    rawToken = AGENT_TOKEN,
    expiresAt = null,
    chosenProjectIds,
  }: AgentTokenRowOptions = {},
) {
  return {
    id: AGENT_TOKEN_ID,
    name: "Release bot",
    tokenHash: tokenHashOf(rawToken),
    scopes,
    organizationId: ORGANIZATION_ID,
    createdAt: new Date("2026-11-01T09:00:00.000Z"),
    expiresAt,
    coversAllProjects: chosenProjectIds === undefined,
    projects: (chosenProjectIds ?? []).map((projectId) => ({ projectId })),
    organization: {
      projects: [
        { id: PROJECT_ID, publicId: PROJECT_PUBLIC_ID },
        { id: OTHER_PROJECT_ID, publicId: "proj_public_2" },
      ],
    },
  };
}

/** A token that reaches only the Organization's other Project. */
export function restrictedAgentTokenRow() {
  return agentTokenRow(ALL_AGENT_SCOPES, {
    chosenProjectIds: [OTHER_PROJECT_ID],
  });
}

/** A token whose expiry has passed. */
export function expiredAgentTokenRow() {
  return agentTokenRow(ALL_AGENT_SCOPES, {
    expiresAt: new Date(Date.now() - 60_000),
  });
}

export const agentApiPrisma = {
  agentToken: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  activityEntry: { createMany: vi.fn() },
  subscription: { findFirst: vi.fn() },
  feedback: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateManyAndReturn: vi.fn(),
  },
  reviewer: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  video: { findFirst: vi.fn(), findMany: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
};

/** A `ready` Video of the token's Project, as the `video` table stores it. */
export const videoRow = {
  id: VIDEO_ID,
  projectId: PROJECT_ID,
  title: "Homepage walkthrough v1",
  filename: "homepage-walkthrough.mp4",
  state: "ready",
  durationMs: 94200,
  width: 1920,
  height: 1080,
  annotationsOpen: true,
  createdAt: new Date("2026-11-04T09:00:00.000Z"),
};

/** A Feedback on a page, triaged. */
export const feedbackRow = {
  id: "feedback_1",
  status: "new",
  description: "The submit button does nothing",
  videoId: null,
  pageUrl: "https://client.test/checkout",
  startMs: null,
  endMs: null,
  frameX: null,
  frameY: null,
  frameWidth: null,
  frameHeight: null,
  selector: "#submit",
  clickX: 12,
  clickY: 34,
  viewportWidth: 1280,
  viewportHeight: 800,
  browserName: "Chrome",
  browserVersion: "120",
  os: "macOS",
  screenshot: { key: "shot.png", provider: "s3", bucket: "assets" },
  metadata: { source: "bugherd" },
  diagnosticTrail: null,
  customMetadata: { userId: "user_42", beta: true },
  reviewer: { name: "Dana" },
  // Assigned: the v1 answer carries no triage field.
  assigneeId: "member_2",
  assignee: {
    id: "member_2",
    user: { name: "Alex Martin", email: "alex@example.test" },
  },
  // Urgent: the v1 answer carries no Priority either.
  priority: 4,
  // Nor a due date.
  dueDate: new Date("2026-12-11T00:00:00.000Z"),
  // Nor its Labels.
  labels: [{ label: { id: "label_1", name: "Bug" } }],
  createdAt: new Date("2026-01-02T03:04:05.000Z"),
  recordingId: null,
  recordingDurationMs: null,
  recordingFormatVersion: null,
  recordingSteps: null,
  recordingStepsVersion: null,
};

/** A Feedback on `videoRow`: an instant with a point, page fields empty. */
export const videoFeedbackRow = {
  id: "feedback_video_1",
  status: "new",
  description: "The logo jumps when the menu opens",
  videoId: VIDEO_ID,
  pageUrl: null,
  startMs: 12340,
  endMs: null,
  frameX: 0.42,
  frameY: 0.61,
  frameWidth: null,
  frameHeight: null,
  selector: null,
  clickX: null,
  clickY: null,
  viewportWidth: null,
  viewportHeight: null,
  browserName: "Chrome",
  browserVersion: "142",
  os: "macOS",
  screenshot: { key: "frame.jpg", provider: "s3", bucket: "assets" },
  metadata: null,
  diagnosticTrail: null,
  customMetadata: null,
  reviewer: { name: "Curious Otter" },
  video: { title: videoRow.title },
  attachments: [],
  labels: [],
  createdAt: new Date("2026-11-04T09:12:33.000Z"),
};

export const getSignedAssetUrlDouble = vi.fn();
/** The dates of the end of v1: unset unless a test sets them. */
export const getApiV1DeprecationDouble = vi.fn();
/** Dates a test sets to see what v1 announces once its end is dated. */
export const API_V1_DEPRECATION = {
  deprecatedAt: new Date("2027-01-12T00:00:00.000Z"),
  sunsetAt: new Date("2028-01-12T00:00:00.000Z"),
};
export const inngestSendDouble = vi.fn();

/**
 * Defaults that let a well-formed request reach its handler body: a token with
 * every scope, a free plan with no subscription row, and a rate limit window
 * with room left. Each test narrows from there.
 */
export function resetAgentApiDoubles() {
  vi.clearAllMocks();

  agentApiPrisma.agentToken.findFirst.mockResolvedValue(agentTokenRow());
  // Fire-and-forget `lastUsedAt` / `lastV1CallAt` write: the handler only
  // calls `.catch` on it.
  agentApiPrisma.agentToken.update.mockResolvedValue(undefined);
  agentApiPrisma.subscription.findFirst.mockResolvedValue(null);
  // Batch form takes the operations, interactive form a callback on the client.
  agentApiPrisma.$transaction.mockImplementation(
    async (
      operations:
        | Promise<unknown>[]
        | ((tx: typeof agentApiPrisma) => Promise<unknown>),
    ) =>
      typeof operations === "function"
        ? operations(agentApiPrisma)
        : Promise.all(operations),
  );
  allowRateLimit();

  getSignedAssetUrlDouble.mockResolvedValue(SIGNED_ASSET_URL);
  getApiV1DeprecationDouble.mockReturnValue(null);
  inngestSendDouble.mockResolvedValue(undefined);

  vi.spyOn(console, "info").mockImplementation(() => {});
}

export function allowRateLimit() {
  agentApiPrisma.$queryRaw.mockResolvedValue(rateLimitRow(1, 0));
}

/** Pushes the counter past any plan ceiling, 30 minutes into the window. */
export function blockRateLimit() {
  agentApiPrisma.$queryRaw.mockResolvedValue(rateLimitRow(100_000));
}

type AgentRequestInit = {
  method?: string;
  /** Omitted → no Authorization header at all. */
  token?: string | null;
  body?: unknown;
  /** Passed through untouched, so a test can send invalid JSON. */
  rawBody?: string;
};

export function agentRequest(url: string, init: AgentRequestInit = {}) {
  const { method = "GET", token = AGENT_TOKEN, body, rawBody } = init;
  const headers = new Headers();
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (body !== undefined || rawBody !== undefined) {
    headers.set("content-type", "application/json");
  }

  return new NextRequest(url, {
    method,
    headers,
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
}

/** The three headers every v1 response carries once `API_V1_DEPRECATION` is set. */
export const API_V1_DEPRECATION_HEADERS = {
  deprecation: "@1799712000",
  sunset: "Wed, 12 Jan 2028 00:00:00 GMT",
  link: '<https://www.faster-fixes.com/docs/api-reference/migrate-from-v1>; rel="deprecation"; type="text/html"',
};

/** The deprecation headers of a response, `null` for each one it lacks. */
export function deprecationHeadersOf(response: Response) {
  return {
    deprecation: response.headers.get("deprecation"),
    sunset: response.headers.get("sunset"),
    link: response.headers.get("link"),
  };
}
