import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  blockRateLimit,
  createAssetDouble,
  inngestSendDouble,
  PROJECT_ID,
  putObjectDouble,
  resetWidgetApiDoubles,
  REVIEWER_ID,
  REVIEWER_NAME,
  STORAGE_BUCKET,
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
  const { putObjectDouble } =
    await import("../_helpers/widget-api-test-doubles");
  return { putObject: putObjectDouble };
});

const { POST } = await import("./route");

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
    comment: "",
    pageUrl: validPayload.pageUrl,
    clickX: null,
    clickY: null,
    selector: null,
    metadata: null,
    reviewer: { id: REVIEWER_ID, name: REVIEWER_NAME },
    createdAt: CREATED_AT,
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

function storedKeys() {
  return putObjectDouble.mock.calls.map(
    ([, object]) => (object as { key: string }).key,
  );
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
});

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
      comment: "",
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

  it("keeps the note when the Reviewer wrote one", async () => {
    await POST(
      uploadRequest(
        uploadForm({ data: { ...validPayload, comment: "  Step 3 hangs.  " } }),
      ),
    );

    const data = createdData();
    expect(data.comment).toBe("Step 3 hangs.");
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
});
