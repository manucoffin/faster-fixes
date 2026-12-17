import { gunzipSync, gzipSync } from "node:zlib";
import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EXTRA_ORIGIN,
  EXTRA_ORIGIN_HOST,
  blockRateLimit,
  createAssetDouble,
  deleteObjectsDouble,
  inngestSendDouble,
  ORGANIZATION_ID,
  PROJECT_ID,
  putObjectDouble,
  resetWidgetApiDoubles,
  REVIEWER_ID,
  REVIEWER_NAME,
  STORAGE_BUCKET,
  SUBSCRIPTION_PERIOD_START,
  subscriptionRow,
  widgetApiPrisma,
  widgetRequest,
} from "../_helpers/widget-api-test-doubles";

vi.mock("@workspace/db", async () => {
  const { widgetApiPrisma } =
    await import("../_helpers/widget-api-test-doubles");
  return { prisma: widgetApiPrisma };
});

vi.mock("@better-upload/server/clients", () => ({ cloudflare: () => ({}) }));

vi.mock("@/server/storage/create-asset", async () => {
  const { createAssetDouble } =
    await import("../_helpers/widget-api-test-doubles");
  return { createAsset: createAssetDouble };
});

vi.mock("@/server/inngest", async () => {
  const { inngestSendDouble } =
    await import("../_helpers/widget-api-test-doubles");
  return { inngest: { send: inngestSendDouble } };
});

vi.mock("@better-upload/server/helpers", async () => {
  const { putObjectDouble, deleteObjectsDouble } =
    await import("../_helpers/widget-api-test-doubles");
  return { putObject: putObjectDouble, deleteObjects: deleteObjectsDouble };
});

const { POST } = await import("./route");

const FREE_PLAN_FEEDBACK_LIMIT =
  PLAN_LIMITS[SubscriptionPlanName.Free].feedbacks;
const FREE_PLAN_NARRATED_RECORDING_LIMIT =
  PLAN_LIMITS[SubscriptionPlanName.Free].narratedRecordings;
const PRO_PLAN_NARRATED_RECORDING_LIMIT =
  PLAN_LIMITS[SubscriptionPlanName.Pro].narratedRecordings;
const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

const RECORDING_ID = "6f1c2b9e-3a4d-4c5e-8f70-1a2b3c4d5e6f";
const ROUTE_URL = `https://app.test/api/v1/feedback/narrated-recording?recordingId=${RECORDING_ID}`;
const CREATED_AT = new Date("2026-11-30T10:00:00.000Z");
const STARTED_AT = Date.parse("2026-11-30T09:58:00.000Z");

const validPayload = {
  pageUrl: "https://client.test/checkout",
  browserName: "Chrome",
  browserVersion: "131",
  os: "macOS",
  viewportWidth: 1440,
  viewportHeight: 900,
  durationMs: 102_000,
  formatVersion: 2,
  languageHint: { languages: ["fr-FR", "en"], documentLang: "fr" },
  audioSegments: [
    {
      contentType: "audio/webm;codecs=opus",
      startedAt: STARTED_AT,
      durationMs: 102_000,
    },
  ],
};

function createdFeedbackRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "feedback_narrated_1",
    status: "new",
    description: "",
    pageUrl: validPayload.pageUrl,
    clickX: null,
    clickY: null,
    selector: null,
    metadata: null,
    reviewer: { id: REVIEWER_ID, name: REVIEWER_NAME },
    createdAt: CREATED_AT,
    recordingForm: "narrated",
    recordingDurationMs: validPayload.durationMs,
    ...overrides,
  };
}

type UploadFormInit = {
  data?: unknown;
  events?: File | null;
  audio?: File[];
};

function audioFile(type = "audio/webm", bytes = 32) {
  return new File([new Uint8Array(bytes)], "audio", { type });
}

function uploadForm({
  data = validPayload,
  events = new File([new Uint8Array(16)], "events.gz", {
    type: "application/gzip",
  }),
  audio = [audioFile()],
}: UploadFormInit = {}) {
  const formData = new FormData();
  formData.set("data", JSON.stringify(data));
  if (events) formData.set("events", events);
  for (const part of audio) formData.append("audio", part);
  return formData;
}

function withoutPart(name: string) {
  const form = uploadForm();
  form.delete(name);
  return form;
}

function withTextPart(name: string) {
  const form = uploadForm();
  form.set(name, "not a file");
  return form;
}

function uploadRequest(
  body: BodyInit = uploadForm(),
  overrides: Parameters<typeof widgetRequest>[1] = {},
  url = ROUTE_URL,
) {
  return widgetRequest(url, { method: "POST", body, ...overrides });
}

/** What the route asked the database to create. */
function createdData() {
  const [args] = widgetApiPrisma.feedback.create.mock.calls[0] as [
    { data: Record<string, unknown> },
  ];
  return args.data;
}

/** The keys the route asked storage to delete, across every batch. */
function deletedKeys() {
  return deleteObjectsDouble.mock.calls.flatMap(([, request]) =>
    (request as { objects: { key: string }[] }).objects.map(({ key }) => key),
  );
}

function storedKeys() {
  return putObjectDouble.mock.calls.map(
    ([, object]) => (object as { key: string }).key,
  );
}

/** A console entry whose message brings the Trail to roughly `bytes`. */
function heavyConsoleEntry(bytes: number) {
  return { level: "log", message: "x".repeat(bytes), timestamp: 1 };
}

beforeEach(() => {
  resetWidgetApiDoubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.stubEnv("STORAGE_BUCKET_NAME", STORAGE_BUCKET);
  // The Asset id names its key, so a row can be traced to its stored object.
  createAssetDouble.mockImplementation(({ key }: { key: string }) =>
    Promise.resolve({ id: `asset:${key}` }),
  );
  widgetApiPrisma.feedback.create.mockResolvedValue(createdFeedbackRow());
  // No Feedback carries the identifier yet: this is a first upload.
  widgetApiPrisma.feedback.findFirst.mockResolvedValue(null);
  // An agency Plan, whose five minutes admit every duration this file sends.
  widgetApiPrisma.subscription.findFirst.mockResolvedValue(
    subscriptionRow({ plan: "agency" }),
  );
});

/** A free Plan holding `narrated` narrated Recordings among `feedbacks` Feedbacks. */
function onFreePlanWith({
  narrated = 0,
  feedbacks = narrated,
}: {
  narrated?: number;
  feedbacks?: number;
}) {
  widgetApiPrisma.subscription.findFirst.mockResolvedValue(null);
  widgetApiPrisma.feedback.count.mockImplementation(
    ({ where }: { where: { recordingForm?: string } }) =>
      Promise.resolve(
        where.recordingForm === "narrated" ? narrated : feedbacks,
      ),
  );
}

/** The payload of a Recording of `durationMs`, in one segment. */
function lastingMs(durationMs: number) {
  return {
    ...validPayload,
    durationMs,
    audioSegments: [{ ...validPayload.audioSegments[0], durationMs }],
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/v1/feedback/narrated-recording", () => {
  it("creates the Feedback and answers with the creation shape", async () => {
    const response = await POST(uploadRequest());

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      id: "feedback_narrated_1",
      status: "new",
      comment: "",
      pageUrl: validPayload.pageUrl,
      clickX: null,
      clickY: null,
      selector: null,
      screenshotUrl: null,
      metadata: null,
      reviewer: { id: REVIEWER_ID, name: REVIEWER_NAME },
      createdAt: CREATED_AT.toISOString(),
      narratedRecording: { durationMs: validPayload.durationMs },
      own: true,
    });
  });

  it("stores the events under the Project's Recordings folder and the audio under its own", async () => {
    await POST(uploadRequest());

    expect(putObjectDouble).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        bucket: STORAGE_BUCKET,
        key: expect.stringMatching(
          new RegExp(`^feedback-recordings/${PROJECT_ID}/.+\\.gz$`),
        ),
        contentType: "application/gzip",
      }),
    );
    expect(putObjectDouble).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        bucket: STORAGE_BUCKET,
        key: expect.stringMatching(
          new RegExp(`^feedback-audio/${PROJECT_ID}/.+\\.webm$`),
        ),
        contentType: "audio/webm",
      }),
    );
  });

  it.each([
    ["audio/webm;codecs=opus", "webm", "audio/webm"],
    ["audio/ogg;codecs=opus", "ogg", "audio/ogg"],
    ["audio/mp4", "m4a", "audio/mp4"],
  ])(
    "stores a %s segment as .%s",
    async (contentType, extension, storedType) => {
      await POST(
        uploadRequest(
          uploadForm({
            data: {
              ...validPayload,
              audioSegments: [
                { ...validPayload.audioSegments[0], contentType },
              ],
            },
          }),
        ),
      );

      expect(putObjectDouble).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          key: expect.stringMatching(
            new RegExp(`^feedback-audio/${PROJECT_ID}/.+\\.${extension}$`),
          ),
          contentType: storedType,
        }),
      );
    },
  );

  it("records a Feedback with no Selection, its events, its form, its identifier and its language hint", async () => {
    await POST(uploadRequest());

    const data = createdData();
    const eventsKey = storedKeys().find((key) =>
      key.startsWith("feedback-recordings/"),
    );
    expect(data).toMatchObject({
      projectId: PROJECT_ID,
      reviewerId: REVIEWER_ID,
      origin: "widget",
      activityEntries: {
        create: {
          type: "feedback.created",
          data: { origin: "widget" },
          actorKind: "reviewer",
          actorReviewerId: REVIEWER_ID,
          actorName: REVIEWER_NAME,
        },
      },
      description: "",
      pageUrl: validPayload.pageUrl,
      browserName: "Chrome",
      viewportWidth: 1440,
      recordingId: `asset:${eventsKey}`,
      recordingDurationMs: 102_000,
      recordingFormatVersion: 2,
      recordingForm: "narrated",
      recordingClientId: RECORDING_ID,
      languageHint: { languages: ["fr-FR", "en"], documentLang: "fr" },
    });
    expect(data.selector).toBeUndefined();
    expect(data.clickX).toBeUndefined();
    expect(data.clickY).toBeUndefined();
  });

  describe("transcript", () => {
    const expectedResponse = {
      id: "feedback_narrated_1",
      status: "new",
      comment: "",
      pageUrl: validPayload.pageUrl,
      clickX: null,
      clickY: null,
      selector: null,
      screenshotUrl: null,
      metadata: null,
      reviewer: { id: REVIEWER_ID, name: REVIEWER_NAME },
      createdAt: CREATED_AT.toISOString(),
      narratedRecording: { durationMs: validPayload.durationMs },
      own: true,
    };

    it("creates a pending transcript with the Feedback when a provider is configured", async () => {
      vi.stubEnv("TRANSCRIPTION_PROVIDER", "openai-compatible");
      vi.stubEnv("TRANSCRIPTION_BASE_URL", "http://whisper.local:8000");
      vi.stubEnv("TRANSCRIPTION_MODEL", "whisper-1");

      const response = await POST(uploadRequest());

      expect(createdData().transcript).toEqual({
        create: { state: "pending" },
      });
      expect(response.status).toBe(201);
      await expect(response.json()).resolves.toEqual(expectedResponse);
    });

    it("writes no transcript when no provider is configured", async () => {
      vi.stubEnv("TRANSCRIPTION_PROVIDER", "");

      const response = await POST(uploadRequest());

      expect(createdData().transcript).toBeUndefined();
      expect(response.status).toBe(201);
      await expect(response.json()).resolves.toEqual(expectedResponse);
    });
  });

  it("links every audio segment to its stored object, in order", async () => {
    const segments = [
      {
        contentType: "audio/ogg;codecs=opus",
        startedAt: STARTED_AT,
        durationMs: 40_000,
      },
      {
        contentType: "audio/ogg;codecs=opus",
        startedAt: STARTED_AT + 41_000,
        durationMs: 60_000,
      },
    ];
    await POST(
      uploadRequest(
        uploadForm({
          data: { ...validPayload, audioSegments: segments },
          audio: [audioFile("audio/ogg", 10), audioFile("audio/ogg", 20)],
        }),
      ),
    );

    const audioAssets = createAssetDouble.mock.calls
      .map(([asset]) => asset as { key: string; size: bigint })
      .filter((asset) => asset.key.startsWith("feedback-audio/"));
    const assetIdOfSize = (size: bigint) =>
      `asset:${audioAssets.find((asset) => asset.size === size)!.key}`;

    const data = createdData();
    expect(data.audioSegments).toEqual({
      create: [
        {
          position: 0,
          assetId: assetIdOfSize(10n),
          contentType: "audio/ogg;codecs=opus",
          startedAt: new Date(STARTED_AT),
          durationMs: 40_000,
        },
        {
          position: 1,
          assetId: assetIdOfSize(20n),
          contentType: "audio/ogg;codecs=opus",
          startedAt: new Date(STARTED_AT + 41_000),
          durationMs: 60_000,
        },
      ],
    });
  });

  describe("a Recording that crossed full page loads", () => {
    // rrweb's EventType values: Meta, FullSnapshot, IncrementalSnapshot, Custom.
    const META = 4;
    const FULL_SNAPSHOT = 2;
    const INCREMENTAL = 3;
    const CUSTOM = 5;

    // Three page sessions: a link followed, then a back navigation. Each load
    // leaves a gap between the last event of one page and the next snapshot.
    const pageSessions = [
      { at: STARTED_AT, marker: { navigationType: "load" } },
      {
        at: STARTED_AT + 32_000,
        marker: { navigationType: "load", referrerPath: "/checkout" },
      },
      {
        at: STARTED_AT + 71_000,
        marker: { navigationType: "back_forward", referrerPath: "/shipping" },
      },
    ];
    const events = pageSessions.flatMap(({ at, marker }) => [
      { type: META, timestamp: at, data: { href: "", width: 1440 } },
      { type: FULL_SNAPSHOT, timestamp: at, data: { node: {} } },
      {
        type: CUSTOM,
        timestamp: at,
        data: { tag: "fasterfixes/page-session", payload: marker },
      },
      { type: INCREMENTAL, timestamp: at + 1_000, data: { source: 2 } },
    ]);
    // Each segment's recorder started a little after its page loaded.
    const segments = [
      {
        contentType: "audio/webm;codecs=opus",
        startedAt: STARTED_AT,
        durationMs: 30_000,
      },
      {
        contentType: "audio/webm;codecs=opus",
        startedAt: STARTED_AT + 32_400,
        durationMs: 37_000,
      },
      {
        contentType: "audio/webm;codecs=opus",
        startedAt: STARTED_AT + 71_300,
        durationMs: 28_000,
      },
    ];
    // Stop minus start: the gaps between the segments are part of it.
    const durationMs = 100_000;
    const eventsBody = gzipSync(JSON.stringify(events));

    function crossedUpload() {
      return uploadRequest(
        uploadForm({
          data: { ...validPayload, durationMs, audioSegments: segments },
          events: new File([new Uint8Array(eventsBody)], "events.gz", {
            type: "application/gzip",
          }),
          audio: [
            audioFile("audio/webm", 11),
            audioFile("audio/webm", 22),
            audioFile("audio/webm", 33),
          ],
        }),
      );
    }

    it("accepts it and stores the events file whole, every snapshot and marker included", async () => {
      const response = await POST(crossedUpload());

      expect(response.status).toBe(201);
      const [, stored] = putObjectDouble.mock.calls.find(([, object]) =>
        (object as { key: string }).key.startsWith("feedback-recordings/"),
      ) as [unknown, { body: Buffer }];
      expect(JSON.parse(gunzipSync(stored.body).toString())).toEqual(events);
    });

    it("links the segments in order with their start instants and durations, and a duration over the gaps", async () => {
      await POST(crossedUpload());

      const audioAssets = createAssetDouble.mock.calls
        .map(([asset]) => asset as { key: string; size: bigint })
        .filter((asset) => asset.key.startsWith("feedback-audio/"));
      const assetIdOfSize = (size: bigint) =>
        `asset:${audioAssets.find((asset) => asset.size === size)!.key}`;

      const data = createdData();
      expect(data.recordingDurationMs).toBe(durationMs);
      expect(data.audioSegments).toEqual({
        create: segments.map((segment, position) => ({
          position,
          assetId: assetIdOfSize(BigInt(11 * (position + 1))),
          contentType: segment.contentType,
          startedAt: new Date(segment.startedAt),
          durationMs: segment.durationMs,
        })),
      });
    });
  });

  it("keeps the note when the Reviewer wrote one", async () => {
    await POST(
      uploadRequest(
        uploadForm({ data: { ...validPayload, comment: "  Step 3 hangs.  " } }),
      ),
    );

    const data = createdData();
    expect(data.description).toBe("Step 3 hangs.");
  });

  it("announces the Feedback once, saying it carries a narrated Recording", async () => {
    await POST(uploadRequest());

    expect(inngestSendDouble).toHaveBeenCalledTimes(1);
    expect(inngestSendDouble).toHaveBeenCalledWith({
      name: "feedback/created",
      data: { feedbackId: "feedback_narrated_1", narratedRecording: true },
    });
  });

  it("answers success when the integrations cannot be told", async () => {
    inngestSendDouble.mockRejectedValue(new Error("event API down"));

    const response = await POST(uploadRequest());

    expect(response.status).toBe(201);
  });

  it("refuses an unknown project identifier", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(null);

    const response = await POST(uploadRequest());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  it("refuses an origin outside the project's registered domain", async () => {
    const response = await POST(
      uploadRequest(uploadForm(), { origin: "https://evil.test" }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  it("accepts an Extra origin of the Project", async () => {
    const response = await POST(
      uploadRequest(uploadForm(), { origin: EXTRA_ORIGIN }),
    );

    expect(response.status).toBe(201);
  });

  it("refuses a subdomain of an Extra origin, which is not implied", async () => {
    const response = await POST(
      uploadRequest(uploadForm(), {
        origin: `https://pr-1.${EXTRA_ORIGIN_HOST}`,
      }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("refuses an invalid reviewer token on an Extra origin", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);
    const response = await POST(
      uploadRequest(uploadForm(), { origin: EXTRA_ORIGIN }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses a request without a reviewer token on an Extra origin", async () => {
    const response = await POST(
      uploadRequest(uploadForm(), {
        origin: EXTRA_ORIGIN,
        reviewerToken: null,
      }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses an invalid reviewer token", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);

    const response = await POST(uploadRequest());

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  it("refuses a rate limited submitter", async () => {
    blockRateLimit();

    const response = await POST(uploadRequest());

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({
      error: "Rate limit exceeded. Try again later.",
    });
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  it("refuses an upload with no identifier", async () => {
    const response = await POST(
      uploadRequest(
        uploadForm(),
        {},
        "https://app.test/api/v1/feedback/narrated-recording",
      ),
    );

    expect(response.status).toBe(400);
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  describe("a repeated identifier", () => {
    beforeEach(() => {
      widgetApiPrisma.feedback.findFirst.mockResolvedValue(
        createdFeedbackRow(),
      );
    });

    it("answers 200 with the Feedback already created and stores nothing", async () => {
      const response = await POST(uploadRequest());

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({
        id: "feedback_narrated_1",
        screenshotUrl: null,
        own: true,
      });
      expect(widgetApiPrisma.feedback.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { projectId: PROJECT_ID, recordingClientId: RECORDING_ID },
        }),
      );
      expect(putObjectDouble).not.toHaveBeenCalled();
      expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
      expect(inngestSendDouble).not.toHaveBeenCalled();
    });

    it("answers 200 even when the Plan is full", async () => {
      onFreePlanWith({ feedbacks: FREE_PLAN_FEEDBACK_LIMIT });

      const response = await POST(uploadRequest());

      expect(response.status).toBe(200);
    });

    it("answers 200 even when the Plan's narrated Recordings are all used", async () => {
      onFreePlanWith({ narrated: FREE_PLAN_NARRATED_RECORDING_LIMIT });

      const response = await POST(uploadRequest());

      expect(response.status).toBe(200);
      expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
    });

    it("answers 200 without reading a body above the cap", async () => {
      const request = uploadRequest(
        uploadForm({ audio: [audioFile("audio/webm", UPLOAD_MAX_BYTES + 1)] }),
      );

      const response = await POST(request);

      expect(response.status).toBe(200);
      expect(request.bodyUsed).toBe(false);
    });
  });

  it("refuses a full free Plan before reading the body", async () => {
    onFreePlanWith({ feedbacks: FREE_PLAN_FEEDBACK_LIMIT });
    const request = uploadRequest();

    const response = await POST(request);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      code: "RESOURCE_LIMIT_EXCEEDED",
      limit: FREE_PLAN_FEEDBACK_LIMIT,
    });
    expect(request.bodyUsed).toBe(false);
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  describe("the usage record", () => {
    it("writes exactly one, for the Project's Organization, in the Feedback's transaction", async () => {
      const usage = { id: "usage_1" };
      widgetApiPrisma.narratedRecordingUsage.create.mockReturnValue(usage);

      const response = await POST(uploadRequest());

      expect(response.status).toBe(201);
      expect(
        widgetApiPrisma.narratedRecordingUsage.create,
      ).toHaveBeenCalledTimes(1);
      // Stamped by the database's clock, never by an instant the Widget sent.
      expect(
        widgetApiPrisma.narratedRecordingUsage.create,
      ).toHaveBeenCalledWith({
        data: { organizationId: ORGANIZATION_ID },
      });
      expect(widgetApiPrisma.$transaction).toHaveBeenCalledWith(
        expect.arrayContaining([usage]),
      );
    });

    it("writes none for a refused upload", async () => {
      onFreePlanWith({ narrated: FREE_PLAN_NARRATED_RECORDING_LIMIT });

      await POST(uploadRequest(uploadForm({ data: lastingMs(30_000) })));

      expect(
        widgetApiPrisma.narratedRecordingUsage.create,
      ).not.toHaveBeenCalled();
    });

    it("writes none for invalid data", async () => {
      await POST(uploadRequest(uploadForm({ data: lastingMs(400_000) })));

      expect(
        widgetApiPrisma.narratedRecordingUsage.create,
      ).not.toHaveBeenCalled();
    });

    it("writes none for a repeated identifier", async () => {
      widgetApiPrisma.feedback.findFirst.mockResolvedValue(
        createdFeedbackRow(),
      );

      const response = await POST(uploadRequest());

      expect(response.status).toBe(200);
      expect(
        widgetApiPrisma.narratedRecordingUsage.create,
      ).not.toHaveBeenCalled();
    });
  });

  describe("the Plan's count of narrated Recordings", () => {
    it("accepts a pro Plan under its monthly count", async () => {
      widgetApiPrisma.subscription.findFirst.mockResolvedValue(
        subscriptionRow({ plan: "pro" }),
      );
      widgetApiPrisma.narratedRecordingUsage.count.mockResolvedValue(
        PRO_PLAN_NARRATED_RECORDING_LIMIT - 1,
      );

      const response = await POST(
        uploadRequest(uploadForm({ data: lastingMs(30_000) })),
      );

      expect(response.status).toBe(201);
    });

    it("refuses a pro Plan at its monthly count for good, before reading the body", async () => {
      widgetApiPrisma.subscription.findFirst.mockResolvedValue(
        subscriptionRow({ plan: "pro" }),
      );
      widgetApiPrisma.narratedRecordingUsage.count.mockResolvedValue(
        PRO_PLAN_NARRATED_RECORDING_LIMIT,
      );
      const request = uploadRequest(uploadForm({ data: lastingMs(30_000) }));

      const response = await POST(request);

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({
        error: "Narrated recording limit reached for this organization's plan.",
        code: "RESOURCE_LIMIT_EXCEEDED",
        current: PRO_PLAN_NARRATED_RECORDING_LIMIT,
        limit: PRO_PLAN_NARRATED_RECORDING_LIMIT,
      });
      expect(request.bodyUsed).toBe(false);
      expect(
        widgetApiPrisma.narratedRecordingUsage.create,
      ).not.toHaveBeenCalled();
    });

    it("counts only this Organization's records since the month started", async () => {
      widgetApiPrisma.subscription.findFirst.mockResolvedValue(
        subscriptionRow({ plan: "pro" }),
      );

      await POST(uploadRequest(uploadForm({ data: lastingMs(30_000) })));

      expect(widgetApiPrisma.narratedRecordingUsage.count).toHaveBeenCalledWith(
        {
          where: {
            organizationId: ORGANIZATION_ID,
            createdAt: { gte: SUBSCRIPTION_PERIOD_START },
          },
        },
      );
    });

    it("accepts a free Plan under its count", async () => {
      onFreePlanWith({ narrated: FREE_PLAN_NARRATED_RECORDING_LIMIT - 1 });

      const response = await POST(
        uploadRequest(uploadForm({ data: lastingMs(30_000) })),
      );

      expect(response.status).toBe(201);
    });

    it("refuses a free Plan at its count for good, before reading the body", async () => {
      onFreePlanWith({ narrated: FREE_PLAN_NARRATED_RECORDING_LIMIT });
      const request = uploadRequest(uploadForm({ data: lastingMs(30_000) }));

      const response = await POST(request);

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({
        error: "Narrated recording limit reached for this organization's plan.",
        code: "RESOURCE_LIMIT_EXCEEDED",
        current: FREE_PLAN_NARRATED_RECORDING_LIMIT,
        limit: FREE_PLAN_NARRATED_RECORDING_LIMIT,
      });
      expect(request.bodyUsed).toBe(false);
      expect(putObjectDouble).not.toHaveBeenCalled();
      expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
    });

    it("never refuses for the count off the cloud", async () => {
      vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
      onFreePlanWith({ narrated: FREE_PLAN_NARRATED_RECORDING_LIMIT + 10 });

      const response = await POST(uploadRequest());

      expect(response.status).toBe(201);
    });
  });

  describe("the owners' email when the count is reached", () => {
    /** The limit-reached events the route emitted. */
    function limitReachedEvents() {
      return inngestSendDouble.mock.calls
        .map(([event]) => event as { name: string; data: unknown })
        .filter(
          ({ name }) =>
            name === "subscription/narrated-recording-limit-reached",
        );
    }

    function onProPlanWith(used: number) {
      widgetApiPrisma.subscription.findFirst.mockResolvedValue(
        subscriptionRow({ plan: "pro" }),
      );
      widgetApiPrisma.narratedRecordingUsage.count.mockResolvedValue(used);
    }

    it("emits the event on the pro Plan's send that reaches the count", async () => {
      onProPlanWith(PRO_PLAN_NARRATED_RECORDING_LIMIT - 1);

      const response = await POST(
        uploadRequest(uploadForm({ data: lastingMs(30_000) })),
      );

      expect(response.status).toBe(201);
      expect(limitReachedEvents()).toEqual([
        {
          name: "subscription/narrated-recording-limit-reached",
          data: { organizationId: ORGANIZATION_ID },
        },
      ]);
    });

    it("emits nothing on a pro Plan send below the count", async () => {
      onProPlanWith(PRO_PLAN_NARRATED_RECORDING_LIMIT - 2);

      await POST(uploadRequest(uploadForm({ data: lastingMs(30_000) })));

      expect(limitReachedEvents()).toEqual([]);
    });

    it("emits the event on the free Plan's send that brings the total to its limit", async () => {
      onFreePlanWith({ narrated: FREE_PLAN_NARRATED_RECORDING_LIMIT - 1 });

      await POST(uploadRequest(uploadForm({ data: lastingMs(30_000) })));

      expect(limitReachedEvents()).toEqual([
        {
          name: "subscription/narrated-recording-limit-reached",
          data: { organizationId: ORGANIZATION_ID },
        },
      ]);
    });

    it("emits nothing on a free Plan send below its limit", async () => {
      onFreePlanWith({ narrated: FREE_PLAN_NARRATED_RECORDING_LIMIT - 2 });

      await POST(uploadRequest(uploadForm({ data: lastingMs(30_000) })));

      expect(limitReachedEvents()).toEqual([]);
    });

    it("emits nothing on a send refused at the count", async () => {
      onProPlanWith(PRO_PLAN_NARRATED_RECORDING_LIMIT);

      await POST(uploadRequest(uploadForm({ data: lastingMs(30_000) })));

      expect(limitReachedEvents()).toEqual([]);
    });

    it("emits nothing on a repeated identifier", async () => {
      onProPlanWith(PRO_PLAN_NARRATED_RECORDING_LIMIT - 1);
      widgetApiPrisma.feedback.findFirst.mockResolvedValue(
        createdFeedbackRow(),
      );

      const response = await POST(uploadRequest());

      expect(response.status).toBe(200);
      expect(limitReachedEvents()).toEqual([]);
    });

    it("emits nothing when the Feedback cannot be written", async () => {
      onProPlanWith(PRO_PLAN_NARRATED_RECORDING_LIMIT - 1);
      widgetApiPrisma.feedback.create.mockRejectedValue(new Error("db down"));

      await POST(uploadRequest(uploadForm({ data: lastingMs(30_000) })));

      expect(limitReachedEvents()).toEqual([]);
    });

    it("never emits the event off the cloud", async () => {
      vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
      onFreePlanWith({ narrated: FREE_PLAN_NARRATED_RECORDING_LIMIT - 1 });

      const response = await POST(uploadRequest());

      expect(response.status).toBe(201);
      expect(limitReachedEvents()).toEqual([]);
    });

    it("answers success when the event cannot be emitted", async () => {
      onProPlanWith(PRO_PLAN_NARRATED_RECORDING_LIMIT - 1);
      inngestSendDouble.mockRejectedValue(new Error("event API down"));

      const response = await POST(
        uploadRequest(uploadForm({ data: lastingMs(30_000) })),
      );

      expect(response.status).toBe(201);
    });
  });

  describe("the Plan's maximum duration", () => {
    it("accepts a Recording within the Plan's duration and its tolerance", async () => {
      onFreePlanWith({});

      const response = await POST(
        uploadRequest(uploadForm({ data: lastingMs(65_000) })),
      );

      expect(response.status).toBe(201);
    });

    it("refuses a Recording above the Plan's duration and under five minutes for good", async () => {
      onFreePlanWith({});

      const response = await POST(
        uploadRequest(uploadForm({ data: lastingMs(65_001) })),
      );

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toMatchObject({
        code: "RESOURCE_LIMIT_EXCEEDED",
      });
      expect(putObjectDouble).not.toHaveBeenCalled();
      expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
    });

    it("refuses a pro Recording above three minutes for good", async () => {
      widgetApiPrisma.subscription.findFirst.mockResolvedValue(
        subscriptionRow({ plan: "pro" }),
      );

      const response = await POST(
        uploadRequest(uploadForm({ data: lastingMs(240_000) })),
      );

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toMatchObject({
        code: "RESOURCE_LIMIT_EXCEEDED",
      });
    });

    it("still answers 422 above five minutes, whatever the Plan", async () => {
      onFreePlanWith({});

      const response = await POST(
        uploadRequest(uploadForm({ data: lastingMs(305_001) })),
      );

      expect(response.status).toBe(422);
    });
  });

  it("refuses a body above 4 MiB", async () => {
    // Serialized first: undici keeps enqueuing a FormData body after the route
    // cancels it, an unhandled rejection a network body never raises.
    const encoded = new Response(
      uploadForm({ audio: [audioFile("audio/webm", UPLOAD_MAX_BYTES)] }),
    );
    const response = await POST(
      uploadRequest(await encoded.arrayBuffer(), {
        headers: { "content-type": encoded.headers.get("content-type") ?? "" },
      }),
    );

    expect(response.status).toBe(413);
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  it("refuses a body that declares a length above 4 MiB", async () => {
    const response = await POST(
      uploadRequest(uploadForm(), {
        headers: { "content-length": String(UPLOAD_MAX_BYTES + 1) },
      }),
    );

    expect(response.status).toBe(413);
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  it("refuses a body that is not a multipart form", async () => {
    const response = await POST(
      uploadRequest("not a form", {
        headers: { "content-type": "multipart/form-data; boundary=missing" },
      }),
    );

    expect(response.status).toBe(400);
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  it.each([
    ["no data part", () => withoutPart("data")],
    ["no events part", () => uploadForm({ events: null })],
    ["an events part that is not a file", () => withTextPart("events")],
    ["an audio part that is not a file", () => withTextPart("audio")],
    [
      "data that is not JSON",
      () => {
        const form = uploadForm();
        form.set("data", "{not json");
        return form;
      },
    ],
  ])("refuses %s with 400", async (_case, buildForm) => {
    const response = await POST(uploadRequest(buildForm()));

    expect(response.status).toBe(400);
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  it.each([
    ["a duration above the maximum", { durationMs: 305_001 }],
    ["an unknown format version", { formatVersion: 1 }],
    ["no audio segment", { audioSegments: [] }],
    [
      "an audio content type outside the recorded containers",
      {
        audioSegments: [
          { ...validPayload.audioSegments[0], contentType: "video/mp4" },
        ],
      },
    ],
    [
      "more segment descriptions than audio parts",
      {
        audioSegments: [
          validPayload.audioSegments[0],
          validPayload.audioSegments[0],
        ],
      },
    ],
  ])("refuses %s with 422", async (_case, override) => {
    const response = await POST(
      uploadRequest(uploadForm({ data: { ...validPayload, ...override } })),
    );

    expect(response.status).toBe(422);
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  it("stores a Trail with a console count and the entries left out per stream", async () => {
    const diagnosticTrail = {
      console: [{ level: "error", message: "Boom", timestamp: 1, count: 3 }],
      network: [],
      leftOut: { console: 40, network: 2 },
    };

    const response = await POST(
      uploadRequest(uploadForm({ data: { ...validPayload, diagnosticTrail } })),
    );

    expect(response.status).toBe(201);
    expect(createdData().diagnosticTrail).toEqual(diagnosticTrail);
  });

  it("refuses a Trail above the byte cap with 422", async () => {
    const response = await POST(
      uploadRequest(
        uploadForm({
          data: {
            ...validPayload,
            diagnosticTrail: {
              console: [heavyConsoleEntry(800 * 1024)],
              network: [],
            },
          },
        }),
      ),
    );

    expect(response.status).toBe(422);
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  it("refuses fewer segment descriptions than audio parts with 422", async () => {
    const response = await POST(
      uploadRequest(uploadForm({ audio: [audioFile(), audioFile()] })),
    );

    expect(response.status).toBe(422);
    expect(putObjectDouble).not.toHaveBeenCalled();
  });

  it("leaves no Feedback and deletes what was stored when an object fails to store", async () => {
    putObjectDouble.mockImplementation((_client, { key }: { key: string }) =>
      key.startsWith("feedback-audio/")
        ? Promise.reject(new Error("bucket unavailable"))
        : Promise.resolve(undefined),
    );

    const response = await POST(uploadRequest());

    expect(response.status).toBe(500);
    expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
    expect(inngestSendDouble).not.toHaveBeenCalled();
    expect(deletedKeys().sort()).toEqual(storedKeys().sort());
    const eventsKey = storedKeys().find((key) =>
      key.startsWith("feedback-recordings/"),
    );
    expect(widgetApiPrisma.asset.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [`asset:${eventsKey}`] } },
    });
  });

  it("deletes what was stored when the database write fails", async () => {
    widgetApiPrisma.feedback.create.mockRejectedValue(new Error("db down"));
    widgetApiPrisma.asset.findMany.mockImplementation(
      ({ where }: { where: { id: { in: string[] } } }) =>
        Promise.resolve(
          where.id.in.map((id) => ({ id, key: id.replace(/^asset:/, "") })),
        ),
    );

    const response = await POST(uploadRequest());

    expect(response.status).toBe(500);
    expect(storedKeys()).toHaveLength(2);
    expect(deletedKeys().sort()).toEqual(storedKeys().sort());
    expect(widgetApiPrisma.asset.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: storedKeys().map((key) => `asset:${key}`) } },
    });
    expect(inngestSendDouble).not.toHaveBeenCalled();
  });

  it("answers the loser of two concurrent uploads with the winner's Feedback", async () => {
    // The winner committed between this request's lookup and its write.
    widgetApiPrisma.feedback.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(createdFeedbackRow({ id: "feedback_winner" }));
    widgetApiPrisma.feedback.create.mockRejectedValue(
      Object.assign(new Error("Unique constraint failed"), { code: "P2002" }),
    );

    const response = await POST(uploadRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      id: "feedback_winner",
    });
    expect(widgetApiPrisma.asset.findMany).toHaveBeenCalled();
    expect(inngestSendDouble).not.toHaveBeenCalled();
  });
});
