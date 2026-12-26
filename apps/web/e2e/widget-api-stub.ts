import type {
  CreateFeedbackData,
  CreateReplyData,
  FeedbackAttachment,
  FeedbackItem,
  Reply,
  WidgetConfig,
} from "@fasterfixes/core";
import type { Page, Request, Route } from "@playwright/test";

import { routeOfferedFiles } from "./offered-files";
import { routeRecorderFile } from "./recorder-file";
import {
  NARRATED_RECORDING_PATH,
  RECORDING_PATH,
  readUploadedAttachment,
  readUploadedNarratedRecording,
} from "./recording-upload";
import type { UploadedNarratedRecording } from "./recording-upload";

export const WIDGET_API_ORIGIN = "http://widget-api.e2e.test";
export const WIDGET_PROJECT_ID = "proj_e2e";

const ATTACHMENTS_PATH = "/api/v1/feedback/attachments";
/** What the Widget asks on each page load without a Reviewer token. */
export const VISITOR_PATH = "/api/v1/widget/visitor";
const REPLIES_PATH = /^\/api\/v1\/feedback\/([^/]+)\/replies$/;

// Answered like the real route: the narrated Recording offered, five minutes at most.
export const ENABLED_CONFIG: WidgetConfig = {
  enabled: true,
  branding: false,
  narratedRecordingOffered: true,
  narratedRecordingMaxDurationSeconds: 300,
};

/**
 * How the stub answers a Recording upload: stored, refused with a 409, failed
 * at the network level, or left without an answer.
 */
type RecordingResponse = "stored" | "refused" | "network-error" | "hang";

/**
 * How the stub answers a narrated Recording upload: stored (201, or 200 with
 * the same Feedback for an identifier already seen), failed with a 500,
 * refused for the Plan, failed at the network level, held with no answer and
 * nothing stored, or stored with its answer lost.
 */
export type NarratedRecordingResponse =
  | "stored"
  | "failed"
  | "plan-refused"
  | "network-error"
  | "hang"
  | "answer-lost";

/** How the stub answers a request of the conversation: as the server does, or with an error. */
export type ConversationAnswer = "ok" | 404 | 500;

/** A promised answer holds the request until it settles. */
type ConversationAnswers = Record<
  "getReplies" | "createReply" | "uploadAttachment",
  ConversationAnswer | Promise<ConversationAnswer>
>;

type StubOptions = {
  config?: WidgetConfig;
  feedback?: FeedbackItem[];
  /** The Replies already under each Feedback, by its id, oldest first. */
  replies?: Record<string, Reply[]>;
  recording?: RecordingResponse;
  narratedRecording?: NarratedRecordingResponse;
};

type StubbedRequest = {
  method: string;
  /** The whole URL, query included. */
  url: string;
  path: string;
  headers: Record<string, string>;
  body: Buffer | null;
};

export type WidgetApiStub = {
  requests: StubbedRequest[];
  requestsTo: (method: string, path: string | RegExp) => StubbedRequest[];
  /** The payload of every create request, in order. */
  createdFeedback: () => (CreateFeedbackData | null)[];
  /** The id the stub gave each created item, in order. */
  createdIds: () => string[];
  /** The URL of every request for the recorder file the script embed inserts. */
  recorderRequests: string[];
  /** Every narrated Recording upload, read into its parts, in order. */
  narratedRecordings: () => UploadedNarratedRecording[];
  /** Changes how later narrated Recording uploads are answered, as for a retry. */
  answerNarratedRecording: (response: NarratedRecordingResponse) => void;
  /** Changes how later config reads are answered: another config, or a 500. */
  answerConfig: (response: WidgetConfig | "failed") => void;
  /** Changes how later requests of the conversation are answered. */
  answerConversation: (changes: Partial<ConversationAnswers>) => void;
  /** The payload of every Reply posted, refused ones included, in order. */
  postedReplies: () => CreateReplyData[];
};

// The widget calls the API cross-origin with custom headers, so every answer,
// preflight included, carries the CORS headers the real proxy sets.
function corsHeaders(request: Request): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": request.headers()["origin"] ?? "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-API-Key, X-Reviewer-Token",
  };
}

export function json(route: Route, status: number, body: unknown) {
  return route.fulfill({
    status,
    headers: corsHeaders(route.request()),
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

/** Answers the session request the app's auth client sends on load. */
export function stubSession(page: Page) {
  return page.route("**/api/auth/get-session", (route) =>
    route.fulfill({ contentType: "application/json", body: "null" }),
  );
}

// The create request is multipart with the payload JSON in a `data` field.
function readCreateData(body: Buffer | null): CreateFeedbackData | null {
  if (!body) return null;
  const match = /name="data"\r\n\r\n([\s\S]*?)\r\n--/.exec(body.toString());
  return match?.[1] ? (JSON.parse(match[1]) as CreateFeedbackData) : null;
}

function toCreatedItem(data: CreateFeedbackData | null): FeedbackItem {
  return {
    id: `e2e-${Date.now().toString(36)}`,
    status: "new",
    comment: data?.comment ?? "",
    pageUrl: data?.pageUrl ?? "",
    clickX: data?.clickX ?? null,
    clickY: data?.clickY ?? null,
    selector: data?.selector ?? null,
    screenshotUrl: null,
    reviewer: { id: "e2e-reviewer", name: "E2E Reviewer" },
    createdAt: new Date().toISOString(),
    metadata: data?.metadata ?? null,
    own: true,
  };
}

function readReplyData(body: Buffer | null) {
  return JSON.parse(body?.toString() ?? "{}") as CreateReplyData;
}

/**
 * Answers every widget HTTP API endpoint for `page` with bodies shaped like
 * the real route handlers, and records each request for assertions. Serves
 * the Widget's lazily loaded files from the workspace build, in place of the
 * CDN. The Feedback list and the Replies are stateful: what is created shows
 * up in later reads.
 */
export async function stubWidgetApi(
  page: Page,
  {
    config = ENABLED_CONFIG,
    feedback = [],
    replies = {},
    recording = "stored",
    narratedRecording = "stored",
  }: StubOptions = {},
): Promise<WidgetApiStub> {
  const requests: StubbedRequest[] = [];
  let items = [...feedback];
  const createdIds: string[] = [];
  let narratedResponse = narratedRecording;
  let configResponse: WidgetConfig | "failed" = config;
  // The Feedback created for each Recording identifier, as the real route keeps it.
  const narratedFeedback = new Map<string, FeedbackItem>();
  const repliesOf = new Map(Object.entries(replies));
  const attachments = new Map<string, FeedbackAttachment>();
  const conversationAnswers: ConversationAnswers = {
    getReplies: "ok",
    createReply: "ok",
    uploadAttachment: "ok",
  };
  const recorderRequests = await routeRecorderFile(page);
  await routeOfferedFiles(page);

  await page.route(`${WIDGET_API_ORIGIN}/**`, async (route) => {
    const request = route.request();
    const method = request.method();
    const { pathname } = new URL(request.url());

    if (method === "OPTIONS") {
      return route.fulfill({ status: 204, headers: corsHeaders(request) });
    }

    const body = request.postDataBuffer();
    const stubbed = {
      method,
      url: request.url(),
      path: pathname,
      headers: request.headers(),
      body,
    };
    requests.push(stubbed);

    if (pathname === "/api/v1/widget/config" && method === "GET") {
      if (configResponse === "failed") {
        return json(route, 500, { error: "Internal error" });
      }
      return json(route, 200, configResponse);
    }
    // No stubbed origin is an Open origin.
    if (pathname === VISITOR_PATH && method === "GET") {
      return json(route, 200, { open: false });
    }
    if (pathname === "/api/v1/feedback" && method === "GET") {
      return json(route, 200, { feedback: items });
    }
    if (pathname === "/api/v1/feedback" && method === "POST") {
      const created = toCreatedItem(readCreateData(body));
      items = [...items, created];
      createdIds.push(created.id);
      return json(route, 201, created);
    }

    if (pathname === NARRATED_RECORDING_PATH && method === "POST") {
      if (narratedResponse === "network-error") return route.abort("failed");
      if (narratedResponse === "hang") return;
      if (narratedResponse === "failed") {
        return json(route, 500, { error: "Internal error" });
      }
      if (narratedResponse === "plan-refused") {
        return json(route, 403, {
          error: "Feedback limit reached for this organization's plan.",
          code: "RESOURCE_LIMIT_EXCEEDED",
          current: 25,
          limit: 25,
        });
      }
      const upload = readUploadedNarratedRecording(stubbed);
      const existing = narratedFeedback.get(upload.recordingId);
      if (existing) return json(route, 200, existing);
      const created = {
        ...toCreatedItem({
          comment: upload.data.comment ?? "",
          pageUrl: upload.data.pageUrl,
          metadata: upload.data.metadata,
        }),
        narratedRecording: { durationMs: upload.data.durationMs },
      };
      narratedFeedback.set(upload.recordingId, created);
      items = [...items, created];
      createdIds.push(created.id);
      if (narratedResponse === "answer-lost") return;
      return json(route, 201, created);
    }

    const screenshotMatch = /^\/api\/v1\/feedback\/([^/]+)\/screenshot$/.exec(
      pathname,
    );
    if (screenshotMatch && method === "PUT") {
      return json(route, 200, {
        screenshotUrl: `${WIDGET_API_ORIGIN}/screenshots/${screenshotMatch[1]}.png`,
      });
    }

    if (RECORDING_PATH.test(pathname) && method === "PUT") {
      if (recording === "refused") {
        return json(route, 409, { error: "Recording already attached" });
      }
      if (recording === "network-error") return route.abort("failed");
      if (recording === "hang") return;
      return route.fulfill({ status: 204, headers: corsHeaders(request) });
    }

    if (pathname === ATTACHMENTS_PATH && method === "POST") {
      const answer = await conversationAnswers.uploadAttachment;
      if (answer !== "ok") return json(route, answer, { error: "Refused" });
      const file = readUploadedAttachment(stubbed);
      const attachment = {
        ...file,
        // Its name, so a test can tell which files a Reply took.
        id: file.filename,
        url: `${WIDGET_API_ORIGIN}/files/${encodeURIComponent(file.filename)}`,
      };
      attachments.set(attachment.id, attachment);
      return json(route, 201, attachment);
    }

    const repliedId = REPLIES_PATH.exec(pathname)?.[1];
    if (repliedId && method === "GET") {
      const answer = await conversationAnswers.getReplies;
      if (answer !== "ok") return json(route, answer, { error: "Refused" });
      return json(route, 200, { replies: repliesOf.get(repliedId) ?? [] });
    }
    if (repliedId && method === "POST") {
      const answer = await conversationAnswers.createReply;
      if (answer !== "ok") return json(route, answer, { error: "Refused" });
      const data = readReplyData(body);
      const earlier = repliesOf.get(repliedId) ?? [];
      const files = (data.attachments ?? []).flatMap(
        (id) => attachments.get(id) ?? [],
      );
      const reply: Reply = {
        id: `e2e-reply-${String(earlier.length + 1)}`,
        body: data.body ?? "",
        author: { kind: "reviewer", name: "E2E Reviewer" },
        createdAt: new Date().toISOString(),
        ...(files.length > 0 && { attachments: files }),
      };
      repliesOf.set(repliedId, [...earlier, reply]);
      return json(route, 201, reply);
    }

    const itemMatch = /^\/api\/v1\/feedback\/([^/]+)$/.exec(pathname);
    const id = itemMatch?.[1];
    if (id && method === "PUT") {
      const { comment } = request.postDataJSON() as { comment: string };
      items = items.map((item) =>
        item.id === id ? { ...item, comment } : item,
      );
      return json(route, 200, {
        id,
        comment,
        updatedAt: new Date().toISOString(),
      });
    }
    if (id && method === "DELETE") {
      items = items.filter((item) => item.id !== id);
      return route.fulfill({ status: 204, headers: corsHeaders(request) });
    }

    return json(route, 404, { error: "Not found" });
  });

  const requestsTo = (method: string, path: string | RegExp) =>
    requests.filter(
      (request) =>
        request.method === method &&
        (typeof path === "string"
          ? request.path === path
          : path.test(request.path)),
    );

  return {
    requests,
    requestsTo,
    createdFeedback: () =>
      requestsTo("POST", "/api/v1/feedback").map((request) =>
        readCreateData(request.body),
      ),
    createdIds: () => [...createdIds],
    recorderRequests,
    narratedRecordings: () =>
      requestsTo("POST", NARRATED_RECORDING_PATH).map(
        readUploadedNarratedRecording,
      ),
    answerNarratedRecording: (response) => {
      narratedResponse = response;
    },
    answerConfig: (response) => {
      configResponse = response;
    },
    answerConversation: (changes) => {
      Object.assign(conversationAnswers, changes);
    },
    postedReplies: () =>
      requestsTo("POST", REPLIES_PATH).map(({ body }) => readReplyData(body)),
  };
}
