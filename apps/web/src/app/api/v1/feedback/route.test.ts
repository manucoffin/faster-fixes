/**
 * Characterization tests: they pin what an installed widget observes today
 * (status, JSON body, headers) on `POST` and `GET /api/v1/feedback`, so the
 * step 5 move to services behind the route boundary can be proven
 * byte-compatible. They assert on responses only, never on how the handler
 * reaches them.
 *
 * A test here that has to change is a broken contract, not a test to update:
 * widgets already installed on customer sites cannot be forced to update.
 */

import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EXTRA_ORIGIN,
  EXTRA_ORIGIN_HOST,
  ALLOWED_ORIGIN,
  attachmentRow,
  attachmentTable,
  blockRateLimit,
  browserHeldReviewerRow,
  createAssetDouble,
  feedbackFormData,
  fillRateLimit,
  getSignedAssetUrlDouble,
  inngestSendDouble,
  OPEN_ORIGIN,
  OPEN_ORIGIN_HOST,
  OTHER_REVIEWER_ID,
  PROJECT_ID,
  projectRow,
  putObjectDouble,
  rateLimitTable,
  resetWidgetApiDoubles,
  REVIEWER_ID,
  REVIEWER_NAME,
  screenshotFile,
  SCREENSHOT_ASSET_ID,
  signedAttachmentUrl,
  SIGNED_ASSET_URL,
  STORAGE_BUCKET,
  subscriptionRow,
  validFeedbackPayload,
  widgetApiPrisma,
  widgetRequest,
} from "./_helpers/widget-api-test-doubles";

const FREE_PLAN_FEEDBACK_LIMIT =
  PLAN_LIMITS[SubscriptionPlanName.Free].feedbacks;

vi.mock("@workspace/db", async () => {
  const { widgetApiPrisma } =
    await import("./_helpers/widget-api-test-doubles");
  return { prisma: widgetApiPrisma };
});

vi.mock("@better-upload/server/clients", () => ({ cloudflare: () => ({}) }));

vi.mock("@/server/storage/create-asset", async () => {
  const { createAssetDouble } =
    await import("./_helpers/widget-api-test-doubles");
  return { createAsset: createAssetDouble };
});

vi.mock("@/server/storage/get-signed-asset-url", async () => {
  const { getSignedAssetUrlDouble } =
    await import("./_helpers/widget-api-test-doubles");
  return { getSignedAssetUrl: getSignedAssetUrlDouble };
});

vi.mock("@/server/inngest", async () => {
  const { inngestSendDouble } =
    await import("./_helpers/widget-api-test-doubles");
  return { inngest: { send: inngestSendDouble } };
});

// Only the signed read of an Attachment: the Screenshot keeps its own path.
vi.mock("@/server/storage/objects", async (importOriginal) => {
  const { storageObjectsDouble } =
    await import("./_helpers/widget-api-test-doubles");
  return {
    ...(await importOriginal<object>()),
    getStorageObjectUrl: storageObjectsDouble.getStorageObjectUrl,
  };
});

vi.mock("@better-upload/server/helpers", async () => {
  const { putObjectDouble } =
    await import("./_helpers/widget-api-test-doubles");
  return { putObject: putObjectDouble };
});

const { GET, POST } = await import("./route");
const { rateLimitKey } = await import("@/server/rate-limit/check-rate-limit");

const ROUTE_URL = "https://app.test/api/v1/feedback";

const CREATED_AT = new Date("2026-01-02T03:04:05.000Z");

const createdFeedbackRow = {
  id: "feedback_1",
  status: "new",
  description: validFeedbackPayload.comment,
  pageUrl: validFeedbackPayload.pageUrl,
  clickX: 12,
  clickY: 34,
  selector: "#submit",
  metadata: null,
  reviewer: { id: REVIEWER_ID, name: REVIEWER_NAME },
  screenshot: null,
  createdAt: CREATED_AT,
};

const listedFeedbackRow = {
  ...createdFeedbackRow,
  reviewerId: REVIEWER_ID,
  origin: "widget",
  attachments: [],
  screenshot: { key: "shot.png", provider: "r2", bucket: STORAGE_BUCKET },
  // Triaged: the Widget's list carries none of the team's fields.
  assigneeId: "member_1",
  priority: 4,
  dueDate: new Date("2026-12-11T00:00:00.000Z"),
  labels: [{ label: { id: "label_1", name: "Bug" } }],
};

function submitRequest(body: BodyInit, overrides = {}) {
  return widgetRequest(ROUTE_URL, { method: "POST", body, ...overrides });
}

/** A console entry whose message brings the Trail to roughly `bytes`. */
function heavyConsoleEntry(bytes: number) {
  return { level: "log", message: "x".repeat(bytes), timestamp: 1 };
}

beforeEach(() => {
  resetWidgetApiDoubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.stubEnv("STORAGE_BUCKET_NAME", STORAGE_BUCKET);
  widgetApiPrisma.feedback.create.mockResolvedValue(createdFeedbackRow);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/v1/feedback", () => {
  it("refuses an unknown project identifier", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(null);

    const response = await POST(submitRequest(feedbackFormData()));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
  });

  it("refuses a request with no project identifier at all", async () => {
    const response = await POST(
      submitRequest(feedbackFormData(), { apiKey: null }),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
  });

  it("refuses an origin outside the project's registered domain", async () => {
    const response = await POST(
      submitRequest(feedbackFormData(), { origin: "https://evil.test" }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("accepts an Extra origin of the Project", async () => {
    const response = await POST(
      submitRequest(feedbackFormData(), { origin: EXTRA_ORIGIN }),
    );

    expect(response.status).toBe(201);
  });

  it("refuses a subdomain of an Extra origin, which is not implied", async () => {
    const response = await POST(
      submitRequest(feedbackFormData(), {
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
      submitRequest(feedbackFormData(), { origin: EXTRA_ORIGIN }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses a request without a reviewer token on an Extra origin", async () => {
    const response = await POST(
      submitRequest(feedbackFormData(), {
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

    const response = await POST(submitRequest(feedbackFormData()));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses a rate limited submitter", async () => {
    blockRateLimit();

    const response = await POST(submitRequest(feedbackFormData()));

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({
      error: "Rate limit exceeded. Try again later.",
    });
  });

  it("refuses a submit that would cross the plan's feedback limit", async () => {
    widgetApiPrisma.feedback.count.mockResolvedValue(FREE_PLAN_FEEDBACK_LIMIT);

    const response = await POST(submitRequest(feedbackFormData()));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Feedback limit reached for this organization's plan.",
      code: "RESOURCE_LIMIT_EXCEEDED",
      current: FREE_PLAN_FEEDBACK_LIMIT,
      limit: FREE_PLAN_FEEDBACK_LIMIT,
    });
    expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
  });

  it("accepts a submit that leaves the plan one feedback under its limit", async () => {
    widgetApiPrisma.feedback.count.mockResolvedValue(
      FREE_PLAN_FEEDBACK_LIMIT - 1,
    );

    const response = await POST(submitRequest(feedbackFormData()));

    expect(response.status).toBe(201);
  });

  it("rejects a body that is not readable as form data", async () => {
    const response = await POST(
      submitRequest("not-a-multipart-body", {
        headers: { "content-type": "multipart/form-data; boundary=broken" },
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid form data",
    });
  });

  it("rejects a form with no data field", async () => {
    const response = await POST(
      submitRequest(feedbackFormData({ data: null })),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Missing data field",
    });
  });

  it("rejects a data field that is not JSON", async () => {
    const response = await POST(
      submitRequest(feedbackFormData({ rawData: "{" })),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid JSON in data field",
    });
  });

  it("rejects a payload that does not match the schema", async () => {
    const response = await POST(
      submitRequest(
        feedbackFormData({ data: { comment: "", pageUrl: "not-a-url" } }),
      ),
    );

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      error: "Validation failed",
      details: {
        formErrors: [],
        fieldErrors: {
          comment: [expect.any(String)],
          pageUrl: [expect.any(String)],
        },
      },
    });
    expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
  });

  it("still refuses an empty comment", async () => {
    const response = await POST(
      submitRequest(
        feedbackFormData({ data: { ...validFeedbackPayload, comment: "  " } }),
      ),
    );

    expect(response.status).toBe(422);
    expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
  });

  it("rejects a page Feedback submitted without a page URL", async () => {
    const response = await POST(
      submitRequest(
        feedbackFormData({ data: { comment: validFeedbackPayload.comment } }),
      ),
    );

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      error: "Validation failed",
      details: {
        formErrors: [],
        fieldErrors: { pageUrl: [expect.any(String)] },
      },
    });
    expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
  });

  it("rejects a screenshot whose type is not an allowed image", async () => {
    const response = await POST(
      submitRequest(
        feedbackFormData({ screenshot: screenshotFile("application/pdf") }),
      ),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid screenshot type. Allowed: PNG, JPEG, WebP",
    });
    expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
  });

  it("rejects a screenshot above the 5MB limit", async () => {
    const response = await POST(
      submitRequest(
        feedbackFormData({
          screenshot: screenshotFile("image/png", 5 * 1024 * 1024 + 1),
        }),
      ),
    );

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      error: "Screenshot exceeds 5MB limit",
    });
  });

  it("creates the feedback and answers with its public shape", async () => {
    const response = await POST(submitRequest(feedbackFormData()));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      id: "feedback_1",
      status: "new",
      comment: validFeedbackPayload.comment,
      pageUrl: validFeedbackPayload.pageUrl,
      clickX: 12,
      clickY: 34,
      selector: "#submit",
      screenshotUrl: null,
      metadata: null,
      reviewer: { id: REVIEWER_ID, name: REVIEWER_NAME },
      createdAt: CREATED_AT.toISOString(),
      // Created by the Reviewer of the token.
      own: true,
    });
    expect(widgetApiPrisma.feedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          projectId: PROJECT_ID,
          reviewerId: REVIEWER_ID,
          origin: "widget",
          description: validFeedbackPayload.comment,
          pageUrl: validFeedbackPayload.pageUrl,
          screenshotId: undefined,
          activityEntries: {
            create: expect.objectContaining({
              type: "feedback.created",
              data: { origin: "widget" },
              actorKind: "reviewer",
              actorReviewerId: REVIEWER_ID,
              actorName: REVIEWER_NAME,
            }),
          },
        }),
      }),
    );
  });

  it("stores Custom metadata and leaves it out of the answer", async () => {
    widgetApiPrisma.feedback.create.mockResolvedValue({
      ...createdFeedbackRow,
      customMetadata: { userId: "user_42", plan: "pro" },
    });

    const response = await POST(
      submitRequest(
        feedbackFormData({
          data: {
            ...validFeedbackPayload,
            customMetadata: { userId: "user_42", plan: "pro" },
          },
        }),
      ),
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.not.toHaveProperty("customMetadata");
    expect(widgetApiPrisma.feedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          customMetadata: { userId: "user_42", plan: "pro" },
        }),
      }),
    );
  });

  // An outdated widget or a hand-written client cannot be forced to respect the
  // limits, so its Feedback is stored normalised rather than lost.
  it("stores over-limit Custom metadata normalised", async () => {
    const keys = Array.from({ length: 55 }, (_, i) => [`key${i}`, i]);

    const response = await POST(
      submitRequest(
        feedbackFormData({
          data: {
            ...validFeedbackPayload,
            customMetadata: {
              note: "x".repeat(600),
              nested: { a: 1 },
              ...Object.fromEntries(keys),
            },
          },
        }),
      ),
    );

    expect(response.status).toBe(201);
    expect(widgetApiPrisma.feedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          customMetadata: {
            note: "x".repeat(500),
            ...Object.fromEntries(keys.slice(0, 49)),
          },
        }),
      }),
    );
  });

  it("stores no Custom metadata when no pair survives", async () => {
    const response = await POST(
      submitRequest(
        feedbackFormData({
          data: { ...validFeedbackPayload, customMetadata: { nested: [1] } },
        }),
      ),
    );

    expect(response.status).toBe(201);
    expect(widgetApiPrisma.feedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ customMetadata: undefined }),
      }),
    );
  });

  it.each([
    ["a string", "user_42"],
    ["a number", 42],
    ["an array", [["userId", "user_42"]]],
  ])("rejects Custom metadata that is %s", async (_, customMetadata) => {
    const response = await POST(
      submitRequest(
        feedbackFormData({
          data: { ...validFeedbackPayload, customMetadata },
        }),
      ),
    );

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      error: "Validation failed",
      details: {
        formErrors: [],
        fieldErrors: { customMetadata: [expect.any(String)] },
      },
    });
    expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
  });

  describe("Diagnostic Trail", () => {
    function submitWithTrail(diagnosticTrail: unknown) {
      return POST(
        submitRequest(
          feedbackFormData({
            data: { ...validFeedbackPayload, diagnosticTrail },
          }),
        ),
      );
    }

    function storedTrail() {
      const [args] = widgetApiPrisma.feedback.create.mock.calls[0] as [
        { data: { diagnosticTrail: unknown } },
      ];
      return args.data.diagnosticTrail;
    }

    it("still accepts the Trail of a Widget already installed", async () => {
      const trail = {
        console: [{ level: "error", message: "Boom", timestamp: 1 }],
        network: [
          {
            method: "GET",
            url: "https://client.test/api",
            status: 500,
            duration: 12,
            timestamp: 2,
          },
        ],
      };

      const response = await submitWithTrail(trail);

      expect(response.status).toBe(201);
      expect(storedTrail()).toEqual(trail);
    });

    it("stores a console count and the entries left out per stream", async () => {
      const trail = {
        console: [{ level: "warn", message: "Retry", timestamp: 1, count: 7 }],
        network: [],
        leftOut: { console: 12, network: 3 },
      };

      const response = await submitWithTrail(trail);

      expect(response.status).toBe(201);
      expect(storedTrail()).toEqual(trail);
    });

    it("accepts more than 200 entries per stream under the byte cap", async () => {
      const entries = Array.from({ length: 1_000 }, (_, index) => ({
        level: "log",
        message: `Tick ${index}`,
        timestamp: index,
      }));

      const response = await submitWithTrail({ console: entries, network: [] });

      expect(response.status).toBe(201);
    });

    it("refuses a Trail above the byte cap", async () => {
      const response = await submitWithTrail({
        console: [heavyConsoleEntry(800 * 1024)],
        network: [],
      });

      expect(response.status).toBe(422);
      await expect(response.json()).resolves.toMatchObject({
        details: { fieldErrors: { diagnosticTrail: [expect.any(String)] } },
      });
      expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
    });

    it.each([
      ["a count below one", { count: 0 }],
      ["a count that is not whole", { count: 1.5 }],
    ])("refuses a console entry with %s", async (_case, override) => {
      const response = await submitWithTrail({
        console: [{ level: "log", message: "Hi", timestamp: 1, ...override }],
        network: [],
      });

      expect(response.status).toBe(422);
    });

    it("refuses a negative left-out count", async () => {
      const response = await submitWithTrail({
        console: [],
        network: [],
        leftOut: { console: -1, network: 0 },
      });

      expect(response.status).toBe(422);
    });
  });

  it("announces the created feedback to the integrations", async () => {
    const response = await POST(submitRequest(feedbackFormData()));

    expect(response.status).toBe(201);
    expect(inngestSendDouble).toHaveBeenCalledWith({
      name: "feedback/created",
      data: { feedbackId: "feedback_1" },
    });
  });

  it("tells the integrations a Recording follows when the widget declares one", async () => {
    const response = await POST(
      submitRequest(
        feedbackFormData({
          data: { ...validFeedbackPayload, recordingFollows: true },
        }),
      ),
    );

    expect(response.status).toBe(201);
    expect(inngestSendDouble).toHaveBeenCalledWith({
      name: "feedback/created",
      data: { feedbackId: "feedback_1", recordingFollows: true },
    });
  });

  it("announces the feedback as before when the widget declares no Recording", async () => {
    const response = await POST(
      submitRequest(
        feedbackFormData({
          data: { ...validFeedbackPayload, recordingFollows: false },
        }),
      ),
    );

    expect(response.status).toBe(201);
    expect(inngestSendDouble).toHaveBeenCalledWith({
      name: "feedback/created",
      data: { feedbackId: "feedback_1" },
    });
  });

  it("stores nothing of the Recording declaration on the feedback", async () => {
    await POST(
      submitRequest(
        feedbackFormData({
          data: { ...validFeedbackPayload, recordingFollows: true },
        }),
      ),
    );

    expect(widgetApiPrisma.feedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({ recordingFollows: true }),
      }),
    );
  });

  it("stores an allowed screenshot and answers with its signed url", async () => {
    widgetApiPrisma.feedback.create.mockResolvedValue(listedFeedbackRow);

    const response = await POST(
      submitRequest(feedbackFormData({ screenshot: screenshotFile() })),
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      screenshotUrl: SIGNED_ASSET_URL,
    });
    expect(putObjectDouble).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        bucket: STORAGE_BUCKET,
        contentType: "image/png",
      }),
    );
    expect(createAssetDouble).toHaveBeenCalledWith(
      expect.objectContaining({
        filename: "screenshot.png",
        mimeType: "image/png",
        size: 8n,
      }),
    );
    expect(widgetApiPrisma.feedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ screenshotId: SCREENSHOT_ASSET_ID }),
      }),
    );
  });

  it("still accepts the feedback when the screenshot upload fails", async () => {
    putObjectDouble.mockRejectedValue(new Error("storage is down"));

    const response = await POST(
      submitRequest(feedbackFormData({ screenshot: screenshotFile() })),
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      id: "feedback_1",
      screenshotUrl: null,
    });
    expect(widgetApiPrisma.feedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ screenshotId: undefined }),
      }),
    );
  });

  it("accepts a localhost origin so the widget can be tested before deploy", async () => {
    const response = await POST(
      submitRequest(feedbackFormData(), { origin: "http://localhost:3000" }),
    );

    expect(response.status).toBe(201);
  });

  describe("with Attachments", () => {
    function submitWithAttachments(attachments: unknown) {
      return POST(
        submitRequest(
          feedbackFormData({
            data: { ...validFeedbackPayload, attachments },
          }),
        ),
      );
    }

    it("attaches the Reviewer's uploads in the creation and answers with them", async () => {
      attachmentTable.set("attachment_1", attachmentRow());
      attachmentTable.set(
        "attachment_2",
        attachmentRow({
          id: "attachment_2",
          filename: "logo.png",
          contentType: "image/png",
          size: 3400,
        }),
      );

      const response = await submitWithAttachments([
        "attachment_1",
        "attachment_2",
      ]);

      expect(response.status).toBe(201);
      await expect(response.json()).resolves.toMatchObject({
        id: "feedback_1",
        attachments: [
          {
            id: "attachment_1",
            filename: "brief.pdf",
            contentType: "application/pdf",
            size: 1200,
            url: signedAttachmentUrl("attachment_1"),
          },
          {
            id: "attachment_2",
            filename: "logo.png",
            contentType: "image/png",
            size: 3400,
            url: signedAttachmentUrl("attachment_2"),
          },
        ],
      });
      expect(attachmentTable.get("attachment_1")).toMatchObject({
        feedbackId: "feedback_1",
      });
      expect(attachmentTable.get("attachment_2")).toMatchObject({
        feedbackId: "feedback_1",
      });
    });

    it("answers as before, with no attachments field, when no id is sent", async () => {
      const response = await POST(submitRequest(feedbackFormData()));

      expect(response.status).toBe(201);
      const body = (await response.json()) as Record<string, unknown>;
      expect(body).not.toHaveProperty("attachments");
    });

    it("refuses an upload of another Reviewer and creates nothing", async () => {
      attachmentTable.set(
        "attachment_1",
        attachmentRow({ uploaderReviewerId: OTHER_REVIEWER_ID }),
      );

      const response = await submitWithAttachments(["attachment_1"]);

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        error: "No Attachment with this id was uploaded by you.",
      });
      expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
      expect(attachmentTable.get("attachment_1")).toMatchObject({
        feedbackId: null,
      });
    });

    it.each([
      [
        "already attached",
        attachmentRow({ feedbackId: "feedback_0" }),
        "This Attachment is already attached. An Attachment attaches once.",
      ],
      [
        "still uploading",
        attachmentRow({ state: "uploading" }),
        "This Attachment is still uploading. Complete its upload first.",
      ],
    ])("refuses an upload %s", async (_case, row, error) => {
      attachmentTable.set("attachment_1", row);

      const response = await submitWithAttachments(["attachment_1"]);

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({ error });
      expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
    });

    it("refuses more than five ids", async () => {
      const response = await submitWithAttachments([
        "a",
        "b",
        "c",
        "d",
        "e",
        "f",
      ]);

      expect(response.status).toBe(422);
      expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
    });

    it("frees the Screenshot it stored when an id is refused", async () => {
      widgetApiPrisma.asset.findMany.mockResolvedValue([
        { id: SCREENSHOT_ASSET_ID, key: "shot.png" },
      ]);

      const response = await POST(
        submitRequest(
          feedbackFormData({
            data: { ...validFeedbackPayload, attachments: ["unknown"] },
            screenshot: screenshotFile(),
          }),
        ),
      );

      expect(response.status).toBe(400);
      expect(widgetApiPrisma.asset.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: [SCREENSHOT_ASSET_ID] } },
      });
    });
  });
});

describe("a Reviewer whose token their browser made on an Open origin", () => {
  beforeEach(() => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(
      projectRow({ openOrigins: [OPEN_ORIGIN_HOST] }),
    );
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(
      browserHeldReviewerRow(),
    );
    widgetApiPrisma.subscription.findFirst.mockResolvedValue(subscriptionRow());
  });

  it("submits Feedback on the Open origin, which goes to the inbox as any other", async () => {
    const response = await POST(
      submitRequest(feedbackFormData(), { origin: OPEN_ORIGIN }),
    );

    expect(response.status).toBe(201);
    expect(inngestSendDouble).toHaveBeenCalledWith(
      expect.objectContaining({ name: "feedback/created" }),
    );
  });

  it("is refused on another Allowed origin", async () => {
    const response = await POST(
      submitRequest(feedbackFormData(), { origin: ALLOWED_ORIGIN }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
    expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
  });

  it("reads its list on the Open origin only", async () => {
    const onOpenOrigin = await GET(
      widgetRequest(ROUTE_URL, { origin: OPEN_ORIGIN }),
    );
    const elsewhere = await GET(
      widgetRequest(ROUTE_URL, { origin: EXTRA_ORIGIN }),
    );

    expect(onOpenOrigin.status).toBe(200);
    expect(elsewhere.status).toBe(403);
  });
});

describe("GET /api/v1/feedback for a visitor of an Open origin, with no token", () => {
  function visitorListRequest(origin = OPEN_ORIGIN) {
    return widgetRequest(ROUTE_URL, { origin, reviewerToken: null });
  }

  beforeEach(() => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(
      projectRow({ openOrigins: [OPEN_ORIGIN_HOST] }),
    );
    widgetApiPrisma.subscription.findFirst.mockResolvedValue(subscriptionRow());
  });

  it("lists every Feedback of the Project with Shared review on, none as their own", async () => {
    widgetApiPrisma.feedback.findMany.mockResolvedValue([
      listedFeedbackRow,
      { ...listedFeedbackRow, id: "feedback_2", reviewerId: OTHER_REVIEWER_ID },
    ]);

    const response = await GET(visitorListRequest());

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      feedback: { id: string; own: boolean }[];
    };
    expect(body.feedback.map(({ id, own }) => ({ id, own }))).toEqual([
      { id: "feedback_1", own: false },
      { id: "feedback_2", own: false },
    ]);
    expect(widgetApiPrisma.feedback.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { projectId: PROJECT_ID } }),
    );
  });

  it("answers an empty list with Shared review off, reading no Feedback", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(
      projectRow({ openOrigins: [OPEN_ORIGIN_HOST], sharedReview: false }),
    );

    const response = await GET(visitorListRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ feedback: [] });
    expect(widgetApiPrisma.feedback.findMany).not.toHaveBeenCalled();
  });

  it("is refused as today on an Allowed origin that is not open", async () => {
    const response = await GET(visitorListRequest(ALLOWED_ORIGIN));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("is refused as today once the list is suspended on Free", async () => {
    widgetApiPrisma.subscription.findFirst.mockResolvedValue(null);

    const response = await GET(visitorListRequest());

    expect(response.status).toBe(403);
  });

  it("refuses a token that is sent and not accepted, even on the Open origin", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);

    const response = await GET(
      widgetRequest(ROUTE_URL, { origin: OPEN_ORIGIN }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses the token of a deactivated Reviewer on the Open origin", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(
      browserHeldReviewerRow({ isActive: false }),
    );

    const response = await GET(
      widgetRequest(ROUTE_URL, { origin: OPEN_ORIGIN }),
    );

    expect(response.status).toBe(403);
  });

  it("refuses a rate limited visitor", async () => {
    blockRateLimit();

    const response = await GET(visitorListRequest());

    expect(response.status).toBe(429);
  });
});

describe("the counters of an Open origin", () => {
  const HOUR = 3_600_000;
  const OPEN_SUBMISSIONS = rateLimitKey(PROJECT_ID, "open:submit");
  const OPEN_READS = rateLimitKey(PROJECT_ID, "open:read");
  const SUBMISSIONS = rateLimitKey(PROJECT_ID, "submit");
  const READS = rateLimitKey(PROJECT_ID, "read");

  function openSubmit(address: string | null = "203.0.113.7") {
    return POST(
      submitRequest(feedbackFormData(), {
        origin: OPEN_ORIGIN,
        headers: address ? { "x-forwarded-for": address } : {},
      }),
    );
  }

  function invitedSubmit() {
    return POST(submitRequest(feedbackFormData(), { origin: ALLOWED_ORIGIN }));
  }

  function addressSubmissionKeys() {
    const prefix = rateLimitKey("", "open:submit:address");
    return [...rateLimitTable.keys()].filter((key) => key.startsWith(prefix));
  }

  /** Whose token the requests send: a browser-held one unless a test says. */
  let currentReviewer: Record<string, unknown>;

  beforeEach(() => {
    currentReviewer = browserHeldReviewerRow();
    widgetApiPrisma.project.findFirst.mockResolvedValue(
      projectRow({ openOrigins: [OPEN_ORIGIN_HOST] }),
    );
    widgetApiPrisma.subscription.findFirst.mockResolvedValue(subscriptionRow());
    widgetApiPrisma.reviewer.findFirst.mockImplementation(() =>
      Promise.resolve(currentReviewer),
    );
  });

  function asInvitedReviewer() {
    currentReviewer = browserHeldReviewerRow({
      createdVia: "member",
      tokenEncrypted: "encrypted_reviewer_token",
    });
  }

  it("charges a browser-held token's submission to the Open origin, never to `submit`", async () => {
    const response = await openSubmit();

    expect(response.status).toBe(201);
    expect(rateLimitTable.get(OPEN_SUBMISSIONS)?.count).toBe(1);
    expect(addressSubmissionKeys()).toHaveLength(1);
    expect(rateLimitTable.has(SUBMISSIONS)).toBe(false);
  });

  it("refuses a 61st submission from one address in the hour, leaving the Project's budget alone", async () => {
    await openSubmit();
    const [key] = addressSubmissionKeys();
    fillRateLimit(key!, 60);

    const response = await openSubmit();

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({
      error: "Rate limit exceeded. Try again later.",
    });
    expect(rateLimitTable.get(OPEN_SUBMISSIONS)?.count).toBe(1);
  });

  it("lets another address submit while one is past its limit", async () => {
    await openSubmit("203.0.113.7");
    const [key] = addressSubmissionKeys();
    fillRateLimit(key!, 60);

    const response = await openSubmit("198.51.100.4");

    expect(response.status).toBe(201);
  });

  it("refuses past 100 open submissions in the Project, whatever the address", async () => {
    fillRateLimit(OPEN_SUBMISSIONS, 100);

    const response = await openSubmit("198.51.100.4");

    expect(response.status).toBe(429);
    expect(widgetApiPrisma.feedback.create).not.toHaveBeenCalled();
  });

  it("applies the Project's limit to a request with no address", async () => {
    const allowed = await openSubmit(null);
    fillRateLimit(OPEN_SUBMISSIONS, 100);
    const refused = await openSubmit(null);

    expect(allowed.status).toBe(201);
    expect(refused.status).toBe(429);
    expect(addressSubmissionKeys()).toEqual([]);
  });

  it("opens again once the window is over", async () => {
    await openSubmit();
    const [key] = addressSubmissionKeys();
    fillRateLimit(key!, 60, HOUR + 1);
    fillRateLimit(OPEN_SUBMISSIONS, 100, HOUR + 1);

    const response = await openSubmit();

    expect(response.status).toBe(201);
  });

  it("still lets an invited Reviewer submit and read once the open counters are full", async () => {
    fillRateLimit(OPEN_SUBMISSIONS, 100);
    fillRateLimit(OPEN_READS, 1000);
    asInvitedReviewer();

    const submitted = await invitedSubmit();
    const read = await GET(widgetRequest(ROUTE_URL, { origin: OPEN_ORIGIN }));

    expect(submitted.status).toBe(201);
    expect(read.status).toBe(200);
  });

  it("still lets a browser-held token submit and read once `submit` and `read` are full", async () => {
    fillRateLimit(SUBMISSIONS, 500);
    fillRateLimit(READS, 1000);

    const submitted = await openSubmit();
    const read = await GET(widgetRequest(ROUTE_URL, { origin: OPEN_ORIGIN }));

    expect(submitted.status).toBe(201);
    expect(read.status).toBe(200);
  });

  it("charges a Reviewer given a New link to the counters of invited Reviewers", async () => {
    currentReviewer = browserHeldReviewerRow({ tokenEncrypted: "encrypted" });
    fillRateLimit(OPEN_SUBMISSIONS, 100);

    const response = await openSubmit();

    expect(response.status).toBe(201);
    expect(rateLimitTable.get(SUBMISSIONS)?.count).toBe(1);
    expect(addressSubmissionKeys()).toEqual([]);
  });

  it("charges a visitor's list to the open reads and refuses it past 1,000", async () => {
    const visitorList = () =>
      GET(
        widgetRequest(ROUTE_URL, { origin: OPEN_ORIGIN, reviewerToken: null }),
      );

    const allowed = await visitorList();
    expect(allowed.status).toBe(200);
    expect(rateLimitTable.get(OPEN_READS)?.count).toBe(1);
    expect(rateLimitTable.has(READS)).toBe(false);

    fillRateLimit(OPEN_READS, 1000);
    const refused = await visitorList();
    expect(refused.status).toBe(429);
  });

  it("refuses a browser-held token's list past the open reads", async () => {
    fillRateLimit(OPEN_READS, 1000);

    const response = await GET(
      widgetRequest(ROUTE_URL, { origin: OPEN_ORIGIN }),
    );

    expect(response.status).toBe(429);
  });

  it("stores no address in clear, and names no Reviewer or Feedback", async () => {
    await openSubmit("203.0.113.7");
    await openSubmit("2001:db8:abcd:12::1");

    const keys = [...rateLimitTable.keys()].join("\n");
    expect(keys).not.toContain("203.0.113.7");
    expect(keys).not.toContain("2001:db8");
    expect(keys).not.toContain(REVIEWER_ID);
    expect(keys).not.toContain("feedback_");
  });
});

describe("GET /api/v1/feedback", () => {
  it("refuses an unknown project identifier", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(null);

    const response = await GET(widgetRequest(ROUTE_URL));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(widgetApiPrisma.feedback.findMany).not.toHaveBeenCalled();
  });

  it("refuses an origin outside the project's registered domain", async () => {
    const response = await GET(
      widgetRequest(ROUTE_URL, { origin: "https://acme.com.evil.test" }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("accepts an Extra origin of the Project", async () => {
    const response = await GET(
      widgetRequest(ROUTE_URL, { origin: EXTRA_ORIGIN }),
    );

    expect(response.status).toBe(200);
  });

  it("refuses a subdomain of an Extra origin, which is not implied", async () => {
    const response = await GET(
      widgetRequest(ROUTE_URL, { origin: `https://pr-1.${EXTRA_ORIGIN_HOST}` }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("refuses an invalid reviewer token on an Extra origin", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);
    const response = await GET(
      widgetRequest(ROUTE_URL, { origin: EXTRA_ORIGIN }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses a request without a reviewer token on an Extra origin", async () => {
    const response = await GET(
      widgetRequest(ROUTE_URL, { origin: EXTRA_ORIGIN, reviewerToken: null }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses a request with no origin and no referer", async () => {
    const response = await GET(widgetRequest(ROUTE_URL, { origin: null }));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("refuses an invalid reviewer token", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);

    const response = await GET(widgetRequest(ROUTE_URL));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses a rate limited reader", async () => {
    blockRateLimit();

    const response = await GET(widgetRequest(ROUTE_URL));

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({
      error: "Rate limit exceeded. Try again later.",
    });
  });

  it("answers an empty project with an empty list", async () => {
    const response = await GET(widgetRequest(ROUTE_URL));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ feedback: [] });
  });

  it("lists the project's feedback with its signed screenshot url", async () => {
    widgetApiPrisma.feedback.findMany.mockResolvedValue([listedFeedbackRow]);

    const response = await GET(widgetRequest(ROUTE_URL));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      feedback: [
        {
          id: "feedback_1",
          status: "new",
          comment: validFeedbackPayload.comment,
          pageUrl: validFeedbackPayload.pageUrl,
          clickX: 12,
          clickY: 34,
          selector: "#submit",
          screenshotUrl: SIGNED_ASSET_URL,
          metadata: null,
          reviewer: { id: REVIEWER_ID, name: REVIEWER_NAME },
          createdAt: CREATED_AT.toISOString(),
          narratedRecording: null,
          own: true,
        },
      ],
    });
    expect(getSignedAssetUrlDouble).toHaveBeenCalledWith({
      key: "shot.png",
      provider: "r2",
      bucket: STORAGE_BUCKET,
    });
  });

  describe("own", () => {
    it("marks the Reviewer's own Feedback as theirs", async () => {
      widgetApiPrisma.feedback.findMany.mockResolvedValue([listedFeedbackRow]);

      const response = await GET(widgetRequest(ROUTE_URL));

      await expect(response.json()).resolves.toMatchObject({
        feedback: [{ id: "feedback_1", own: true }],
      });
    });

    it("marks another Reviewer's Feedback as not theirs", async () => {
      widgetApiPrisma.feedback.findMany.mockResolvedValue([
        {
          ...listedFeedbackRow,
          reviewerId: OTHER_REVIEWER_ID,
          reviewer: { id: OTHER_REVIEWER_ID, name: "Sam" },
        },
      ]);

      const response = await GET(widgetRequest(ROUTE_URL));

      await expect(response.json()).resolves.toMatchObject({
        feedback: [{ id: "feedback_1", own: false }],
      });
    });

    it("marks an imported Feedback as nobody's, even attributed to the Reviewer of the token", async () => {
      widgetApiPrisma.feedback.findMany.mockResolvedValue([
        { ...listedFeedbackRow, origin: "import" },
      ]);

      const response = await GET(widgetRequest(ROUTE_URL));

      await expect(response.json()).resolves.toMatchObject({
        feedback: [{ id: "feedback_1", own: false }],
      });
    });
  });

  it("gives each Feedback its Attachments, another Reviewer's with Shared review on", async () => {
    widgetApiPrisma.feedback.findMany.mockResolvedValue([
      {
        ...listedFeedbackRow,
        reviewer: { id: OTHER_REVIEWER_ID, name: "Sam" },
        attachments: [attachmentRow({ feedbackId: "feedback_1" })],
      },
    ]);

    const response = await GET(widgetRequest(ROUTE_URL));

    await expect(response.json()).resolves.toMatchObject({
      feedback: [
        {
          id: "feedback_1",
          reviewer: { id: OTHER_REVIEWER_ID },
          attachments: [
            {
              id: "attachment_1",
              filename: "brief.pdf",
              contentType: "application/pdf",
              size: 1200,
              url: signedAttachmentUrl("attachment_1"),
            },
          ],
        },
      ],
    });
    // Read with the Feedback itself, so whatever hides a Feedback hides them.
    expect(widgetApiPrisma.feedback.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          attachments: expect.objectContaining({ where: { state: "ready" } }),
        }),
      }),
    );
  });

  it("publishes an Archived Feedback as closed, the word the Widget hides", async () => {
    widgetApiPrisma.feedback.findMany.mockResolvedValue([
      { ...listedFeedbackRow, status: "archived" },
    ]);

    const response = await GET(widgetRequest(ROUTE_URL));

    await expect(response.json()).resolves.toMatchObject({
      feedback: [{ id: "feedback_1", status: "closed" }],
    });
  });

  it("gives a Feedback about a narrated Recording its duration, and no other Feedback one", async () => {
    widgetApiPrisma.feedback.findMany.mockResolvedValue([
      {
        ...listedFeedbackRow,
        id: "feedback_narrated",
        description: "",
        clickX: null,
        clickY: null,
        selector: null,
        screenshot: null,
        recordingForm: "narrated",
        recordingDurationMs: 102_400,
      },
      {
        ...listedFeedbackRow,
        recordingForm: "automatic",
        recordingDurationMs: 12_000,
      },
    ]);

    const response = await GET(widgetRequest(ROUTE_URL));

    const body = (await response.json()) as {
      feedback: { id: string; narratedRecording: unknown }[];
    };
    expect(
      body.feedback.map(({ id, narratedRecording }) => ({
        id,
        narratedRecording,
      })),
    ).toEqual([
      { id: "feedback_narrated", narratedRecording: { durationMs: 102_400 } },
      { id: "feedback_1", narratedRecording: null },
    ]);
  });

  it("never returns Custom metadata to a Reviewer", async () => {
    widgetApiPrisma.feedback.findMany.mockResolvedValue([
      { ...listedFeedbackRow, customMetadata: { userId: "user_42" } },
    ]);

    const response = await GET(widgetRequest(ROUTE_URL));

    const body = (await response.json()) as { feedback: object[] };
    expect(body.feedback[0]).not.toHaveProperty("customMetadata");
    expect(widgetApiPrisma.feedback.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        omit: expect.objectContaining({ customMetadata: true }),
      }),
    );
  });

  it("never selects the transcript of a narrated Recording", async () => {
    await GET(widgetRequest(ROUTE_URL));

    const [args] = widgetApiPrisma.feedback.findMany.mock.calls[0] as [
      { include?: Record<string, unknown>; select?: unknown },
    ];
    expect(args.select).toBeUndefined();
    expect(args.include).not.toHaveProperty("transcript");
  });

  it("narrows the list to one page when a url is given", async () => {
    await GET(widgetRequest(`${ROUTE_URL}?url=${ALLOWED_ORIGIN}/checkout`));

    expect(widgetApiPrisma.feedback.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          projectId: PROJECT_ID,
          pageUrl: `${ALLOWED_ORIGIN}/checkout`,
        },
      }),
    );
  });

  describe("with Shared review off", () => {
    beforeEach(() => {
      widgetApiPrisma.project.findFirst.mockResolvedValue(
        projectRow({ sharedReview: false }),
      );
    });

    it("lists only the Reviewer's own Feedback, never an imported one", async () => {
      await GET(widgetRequest(ROUTE_URL));

      expect(widgetApiPrisma.feedback.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            projectId: PROJECT_ID,
            reviewerId: REVIEWER_ID,
            origin: { not: "import" },
          },
        }),
      );
    });

    it("keeps narrowing to one page when a url is given", async () => {
      await GET(widgetRequest(`${ROUTE_URL}?url=${ALLOWED_ORIGIN}/checkout`));

      expect(widgetApiPrisma.feedback.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            projectId: PROJECT_ID,
            pageUrl: `${ALLOWED_ORIGIN}/checkout`,
            reviewerId: REVIEWER_ID,
            origin: { not: "import" },
          },
        }),
      );
    });

    it("answers with the Reviewer's Feedback alone, with no count or placeholder for the others", async () => {
      widgetApiPrisma.feedback.findMany.mockResolvedValue([listedFeedbackRow]);

      const response = await GET(widgetRequest(ROUTE_URL));

      expect(response.status).toBe(200);
      const body = (await response.json()) as Record<string, unknown>;
      expect(Object.keys(body)).toEqual(["feedback"]);
      expect(body.feedback).toHaveLength(1);
    });
  });
});
