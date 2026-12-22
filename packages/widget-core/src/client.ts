import type {
  AttachmentUpload,
  CreateFeedbackData,
  CreateFeedbackResponse,
  CreateReplyData,
  CreateReviewerResponse,
  FeedbackAttachment,
  FeedbackClient,
  FeedbackListResponse,
  NarratedRecordingUpload,
  NarratedRecordingUploadOptions,
  NarratedRecordingUploadResult,
  RecordingDetails,
  Reply,
  ReplyListResponse,
  UpdateFeedbackData,
  UpdateFeedbackResponse,
  VisitorAccess,
  WidgetConfig,
} from "./types.js";
import { DEFAULT_API_ORIGIN } from "./constants.js";

// The code the widget API answers with when the Plan's capacity is reached.
const RESOURCE_LIMIT_EXCEEDED = "RESOURCE_LIMIT_EXCEEDED";

export type ClientOptions = {
  apiKey: string;
  apiOrigin?: string;
};

export class FasterFixesClient implements FeedbackClient {
  private apiKey: string;
  private apiOrigin: string;

  constructor(options: ClientOptions) {
    this.apiKey = options.apiKey;
    this.apiOrigin = (options.apiOrigin ?? DEFAULT_API_ORIGIN).replace(
      /\/$/,
      "",
    );
  }

  private headers(reviewerToken?: string | null) {
    const h: Record<string, string> = {
      "X-API-Key": this.apiKey,
    };
    if (reviewerToken) {
      h["X-Reviewer-Token"] = reviewerToken;
    }
    return h;
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const res = await fetch(`${this.apiOrigin}${path}`, init);
    if (!res.ok) {
      const body: unknown = await res.json().catch(() => null);
      throw toApiError(res.status, body);
    }
    // 204 No Content
    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  }

  async getConfig(reviewerToken?: string): Promise<WidgetConfig> {
    return this.request<WidgetConfig>("/api/v1/widget/config", {
      method: "GET",
      headers: this.headers(reviewerToken),
    });
  }

  /**
   * Asked on every page load by a browser with no Reviewer token. The Project
   * travels in the query and no header is set, so the browser sends no
   * preflight and may keep a closed answer as the server allows.
   */
  async getVisitorAccess(): Promise<VisitorAccess> {
    const query = new URLSearchParams({ project: this.apiKey }).toString();
    return this.request<VisitorAccess>(`/api/v1/widget/visitor?${query}`, {
      method: "GET",
    });
  }

  async createReviewer(
    name: string,
    secret: string,
  ): Promise<CreateReviewerResponse> {
    return this.request<CreateReviewerResponse>("/api/v1/widget/reviewer", {
      method: "POST",
      headers: {
        ...this.headers(secret),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name }),
    });
  }

  async getFeedback(
    reviewerToken: string | null,
    url?: string,
  ): Promise<FeedbackListResponse> {
    const query = url ? `?${new URLSearchParams({ url }).toString()}` : "";
    return this.request<FeedbackListResponse>(`/api/v1/feedback${query}`, {
      method: "GET",
      headers: this.headers(reviewerToken),
    });
  }

  async createFeedback(
    data: CreateFeedbackData,
    reviewerToken: string,
    screenshot?: Blob,
  ): Promise<CreateFeedbackResponse> {
    const formData = new FormData();
    formData.append("data", JSON.stringify(data));
    if (screenshot) {
      formData.append("screenshot", screenshot, "screenshot.png");
    }

    return this.request<CreateFeedbackResponse>("/api/v1/feedback", {
      method: "POST",
      headers: this.headers(reviewerToken),
      body: formData,
    });
  }

  async updateFeedback(
    id: string,
    data: UpdateFeedbackData,
    reviewerToken: string,
  ): Promise<UpdateFeedbackResponse> {
    return this.request<UpdateFeedbackResponse>(`/api/v1/feedback/${id}`, {
      method: "PUT",
      headers: {
        ...this.headers(reviewerToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
  }

  async deleteFeedback(id: string, reviewerToken: string): Promise<void> {
    return this.request<void>(`/api/v1/feedback/${id}`, {
      method: "DELETE",
      headers: this.headers(reviewerToken),
    });
  }

  async attachScreenshot(
    feedbackId: string,
    screenshot: Blob,
    reviewerToken: string,
  ): Promise<void> {
    const formData = new FormData();
    formData.append("screenshot", screenshot, "screenshot.png");

    await this.request<unknown>(`/api/v1/feedback/${feedbackId}/screenshot`, {
      method: "PUT",
      headers: this.headers(reviewerToken),
      body: formData,
    });
  }

  async attachRecording(
    feedbackId: string,
    recording: Blob,
    details: RecordingDetails,
    reviewerToken: string,
  ): Promise<void> {
    const formData = new FormData();
    formData.append("recording", recording, "recording.gz");
    formData.append("durationMs", String(details.durationMs));
    formData.append("formatVersion", String(details.formatVersion));

    await this.request<void>(`/api/v1/feedback/${feedbackId}/recording`, {
      method: "PUT",
      headers: this.headers(reviewerToken),
      body: formData,
    });
  }

  /** Sends one file, which the server stores as a `ready` Attachment. */
  async uploadAttachment(
    { file, filename, contentType }: AttachmentUpload,
    reviewerToken: string,
  ): Promise<FeedbackAttachment> {
    const formData = new FormData();
    // The server reads the part's own type, which must be the declared one.
    formData.append("file", file.slice(0, file.size, contentType), filename);

    return this.request<FeedbackAttachment>("/api/v1/feedback/attachments", {
      method: "POST",
      headers: this.headers(reviewerToken),
      body: formData,
    });
  }

  /** The Replies of the Reviewer's own Feedback, oldest first. */
  async getReplies(
    feedbackId: string,
    reviewerToken: string,
  ): Promise<ReplyListResponse> {
    return this.request<ReplyListResponse>(
      `/api/v1/feedback/${encodeURIComponent(feedbackId)}/replies`,
      { method: "GET", headers: this.headers(reviewerToken) },
    );
  }

  /** Posts a Reply under the Reviewer's own Feedback. */
  async createReply(
    feedbackId: string,
    data: CreateReplyData,
    reviewerToken: string,
  ): Promise<Reply> {
    return this.request<Reply>(
      `/api/v1/feedback/${encodeURIComponent(feedbackId)}/replies`,
      {
        method: "POST",
        headers: {
          ...this.headers(reviewerToken),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      },
    );
  }

  /**
   * Sends a narrated Recording and its Feedback in one atomic request
   * (ADR-0029). `XMLHttpRequest` rather than `fetch`, which reports no upload
   * progress. Never rejects: every ending is a result.
   */
  sendNarratedRecording(
    { recordingId, data, events, audio }: NarratedRecordingUpload,
    reviewerToken: string,
    { onProgress }: NarratedRecordingUploadOptions = {},
  ): Promise<NarratedRecordingUploadResult> {
    const formData = new FormData();
    formData.append("data", JSON.stringify(data));
    formData.append("events", events, "events.gz");
    audio.forEach((segment, position) => {
      formData.append("audio", segment, `audio-${position}`);
    });

    const query = new URLSearchParams({ recordingId }).toString();
    const url = `${this.apiOrigin}/api/v1/feedback/narrated-recording?${query}`;

    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      for (const [name, value] of Object.entries(this.headers(reviewerToken))) {
        xhr.setRequestHeader(name, value);
      }
      if (onProgress) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            onProgress(event.loaded / event.total);
          }
        };
      }
      xhr.onload = () => resolve(toNarratedRecordingResult(xhr));
      xhr.onerror = () => resolve({ outcome: "failed", status: 0 });
      xhr.onabort = () => resolve({ outcome: "failed", status: 0 });
      xhr.ontimeout = () => resolve({ outcome: "failed", status: 0 });
      xhr.send(formData);
    });
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function toNarratedRecordingResult(
  xhr: XMLHttpRequest,
): NarratedRecordingUploadResult {
  const body = parseJson(xhr.responseText);
  // 200 answers a retry with the Feedback the first request created.
  if (xhr.status === 200 || xhr.status === 201) {
    return typeof body === "object" && body !== null && "id" in body
      ? { outcome: "sent", feedback: body as CreateFeedbackResponse }
      : { outcome: "failed", status: xhr.status };
  }
  if (
    xhr.status === 403 &&
    typeof body === "object" &&
    body !== null &&
    "code" in body &&
    body.code === RESOURCE_LIMIT_EXCEEDED
  ) {
    return { outcome: "plan-refused" };
  }
  return { outcome: "failed", status: xhr.status };
}

// The error body comes from the network, so its shape is checked rather than trusted.
function toApiError(status: number, body: unknown) {
  if (typeof body !== "object" || body === null) {
    return new ApiError(status, "Request failed");
  }
  const message =
    "error" in body && typeof body.error === "string"
      ? body.error
      : "Request failed";
  const details = "details" in body ? body.details : undefined;
  return new ApiError(status, message, details);
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
