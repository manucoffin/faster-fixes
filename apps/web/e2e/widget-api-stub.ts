import type {
  CreateFeedbackData,
  FeedbackItem,
  WidgetConfig,
} from "@fasterfixes/core";
import type { Page, Request, Route } from "@playwright/test";

import { routeRecorderFile } from "./recorder-file";
import {
  NARRATED_RECORDING_PATH,
  readUploadedNarratedRecording,
} from "./recording-upload";
import type { UploadedNarratedRecording } from "./recording-upload";

export const WIDGET_API_ORIGIN = "http://widget-api.e2e.test";
export const WIDGET_PROJECT_ID = "proj_e2e";

// Answered like the real route: the narrated Recording offered, five minutes at most.
const ENABLED_CONFIG: WidgetConfig = {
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

type StubOptions = {
  config?: WidgetConfig;
  feedback?: FeedbackItem[];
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

function json(route: Route, status: number, body: unknown) {
  return route.fulfill({
    status,
    headers: corsHeaders(route.request()),
    contentType: "application/json",
    body: JSON.stringify(body),
  });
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

/**
 * Answers every widget HTTP API endpoint for `page` with bodies shaped like
 * the real route handlers, and records each request for assertions. Serves
 * the recorder file from the workspace build, in place of the CDN. The
 * Feedback list is stateful: a created item shows up in later list calls.
 */
export async function stubWidgetApi(
  page: Page,
  {
    config = ENABLED_CONFIG,
    feedback = [],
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
  const recorderRequests = await routeRecorderFile(page);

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

    if (
      /^\/api\/v1\/feedback\/[^/]+\/recording$/.test(pathname) &&
      method === "PUT"
    ) {
      if (recording === "refused") {
        return json(route, 409, { error: "Recording already attached" });
      }
      if (recording === "network-error") return route.abort("failed");
      if (recording === "hang") return;
      return route.fulfill({ status: 204, headers: corsHeaders(request) });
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
  };
}
