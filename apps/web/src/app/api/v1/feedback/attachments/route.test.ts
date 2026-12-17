/**
 * The Widget's upload of one Attachment, called with a real request over the
 * widget API's doubles: the database fake with its Attachment table and the
 * storage objects double.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EXTRA_ORIGIN,
  EXTRA_ORIGIN_HOST,
  attachmentRow,
  attachmentTable,
  blockRateLimit,
  ORGANIZATION_ID,
  resetWidgetApiDoubles,
  REVIEWER_ID,
  REVIEWER_NAME,
  signedAttachmentUrl,
  storedObjects,
  STORAGE_BUCKET,
  validFeedbackPayload,
  widgetApiPrisma,
  widgetRequest,
} from "../_helpers/widget-api-test-doubles";

vi.mock("@workspace/db", async () => {
  const { widgetApiPrisma } =
    await import("../_helpers/widget-api-test-doubles");
  return { prisma: widgetApiPrisma };
});

vi.mock("@/server/storage/objects", async () => {
  const { storageObjectsDouble } =
    await import("../_helpers/widget-api-test-doubles");
  return storageObjectsDouble;
});

vi.mock("@/server/inngest", () => ({
  inngest: { send: () => Promise.resolve() },
}));

const { POST } = await import("./route");
const { POST: createFeedbackPOST } = await import("../route");

const ROUTE_URL = "https://app.test/api/v1/feedback/attachments";
const FEEDBACK_URL = "https://app.test/api/v1/feedback";

const PDF = Buffer.from("%PDF-1.7\nthe brief");
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function pngOf(bytes: number) {
  const body = new Uint8Array(bytes);
  body.set(PNG_SIGNATURE);
  return body;
}

function uploadRequest(
  file?: File,
  overrides: Parameters<typeof widgetRequest>[1] = {},
) {
  const formData = new FormData();
  if (file) formData.set("file", file);
  return widgetRequest(ROUTE_URL, {
    method: "POST",
    body: formData,
    ...overrides,
  });
}

function pdfFile(name = "brief.pdf") {
  return new File([PDF], name, { type: "application/pdf" });
}

const CREATED_AT = new Date("2026-01-02T03:04:05.000Z");

beforeEach(() => {
  resetWidgetApiDoubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.stubEnv("STORAGE_PROVIDER", "local");
  vi.stubEnv("STORAGE_BUCKET_NAME", STORAGE_BUCKET);
  widgetApiPrisma.feedback.create.mockResolvedValue({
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
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/v1/feedback/attachments", () => {
  it("refuses an unknown project identifier", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(null);

    const response = await POST(uploadRequest(pdfFile()));

    expect(response.status).toBe(401);
    expect(storedObjects.size).toBe(0);
  });

  it("refuses an origin outside the project's registered domain", async () => {
    const response = await POST(
      uploadRequest(pdfFile(), { origin: "https://evil.test" }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("accepts an Extra origin of the Project", async () => {
    const response = await POST(
      uploadRequest(pdfFile(), { origin: EXTRA_ORIGIN }),
    );

    expect(response.status).toBe(201);
  });

  it("refuses a subdomain of an Extra origin, which is not implied", async () => {
    const response = await POST(
      uploadRequest(pdfFile(), { origin: `https://pr-1.${EXTRA_ORIGIN_HOST}` }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("refuses an invalid reviewer token on an Extra origin", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);
    const response = await POST(
      uploadRequest(pdfFile(), { origin: EXTRA_ORIGIN }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses a request without a reviewer token on an Extra origin", async () => {
    const response = await POST(
      uploadRequest(pdfFile(), { origin: EXTRA_ORIGIN, reviewerToken: null }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
  });

  it("refuses an invalid reviewer token", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);

    const response = await POST(uploadRequest(pdfFile()));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Invalid reviewer token",
    });
    expect(storedObjects.size).toBe(0);
  });

  it("counts each file on the Project's submit counter", async () => {
    blockRateLimit();

    const response = await POST(uploadRequest(pdfFile()));

    expect(response.status).toBe(429);
    expect(storedObjects.size).toBe(0);
  });

  it("stores the file and answers with a ready Attachment of the Reviewer", async () => {
    const response = await POST(uploadRequest(pdfFile()));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      id: "attachment_1",
      filename: "brief.pdf",
      contentType: "application/pdf",
      size: PDF.length,
      url: signedAttachmentUrl("attachment_1"),
    });
    expect(
      storedObjects.get(`attachments/${ORGANIZATION_ID}/attachment_1/file`),
    ).toEqual(PDF);
    expect(attachmentTable.get("attachment_1")).toMatchObject({
      state: "ready",
      uploaderKind: "reviewer",
      uploaderReviewerId: REVIEWER_ID,
      feedbackId: null,
    });
  });

  it("uploads a file, then creates a Feedback whose item carries it", async () => {
    const uploaded = (await (await POST(uploadRequest(pdfFile()))).json()) as {
      id: string;
    };

    const formData = new FormData();
    formData.set(
      "data",
      JSON.stringify({ ...validFeedbackPayload, attachments: [uploaded.id] }),
    );
    const response = await createFeedbackPOST(
      widgetRequest(FEEDBACK_URL, { method: "POST", body: formData }),
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      id: "feedback_1",
      attachments: [
        {
          id: uploaded.id,
          filename: "brief.pdf",
          url: signedAttachmentUrl(uploaded.id),
        },
      ],
    });
  });

  it("refuses a request with no file", async () => {
    const response = await POST(uploadRequest());

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Missing file" });
  });

  it("refuses a file above 4,000,000 bytes and stores nothing", async () => {
    const response = await POST(
      uploadRequest(
        new File([pngOf(4_000_001)], "photo.png", { type: "image/png" }),
      ),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Files must be 4,000,000 bytes or less.",
    });
    expect(storedObjects.size).toBe(0);
    expect(attachmentTable.size).toBe(0);
  });

  it("stops reading a body past its cap", async () => {
    const formData = new FormData();
    formData.set(
      "file",
      new File([pngOf(5_000_000)], "photo.png", { type: "image/png" }),
    );
    // Sent as bytes, like a socket: undici's FormData stream throws an
    // unhandled rejection when the route cancels it mid-read.
    const multipart = new Response(formData);
    const response = await POST(
      widgetRequest(ROUTE_URL, {
        method: "POST",
        body: new Uint8Array(await multipart.arrayBuffer()),
        headers: {
          "content-type": multipart.headers.get("content-type") ?? "",
        },
      }),
    );

    expect(response.status).toBe(413);
    expect(storedObjects.size).toBe(0);
  });

  it.each([
    [
      "a type outside the closed list",
      new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" }),
      "This file type is not supported.",
    ],
    [
      "content that does not match its type",
      new File(["MZ\u0000\u0000"], "brief.pdf", { type: "application/pdf" }),
      "The content of the file does not match its declared type, application/pdf.",
    ],
  ])("refuses %s and stores nothing", async (_case, file, error) => {
    const response = await POST(uploadRequest(file));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error });
    expect(storedObjects.size).toBe(0);
    expect(attachmentTable.size).toBe(0);
  });

  it("answers a neutral refusal when Attachment storage is full, and a Feedback is still created without the file", async () => {
    attachmentTable.set(
      "attachment_0",
      attachmentRow({ id: "attachment_0", size: 100_000_000 }),
    );

    const response = await POST(uploadRequest(pdfFile()));

    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: string };
    expect(body).toEqual({ error: "This file cannot be stored." });
    expect(body.error).not.toMatch(/plan|organization/i);
    expect(storedObjects.size).toBe(0);
    expect(attachmentTable.size).toBe(1);

    const formData = new FormData();
    formData.set("data", JSON.stringify(validFeedbackPayload));
    const created = await createFeedbackPOST(
      widgetRequest(FEEDBACK_URL, { method: "POST", body: formData }),
    );
    expect(created.status).toBe(201);
  });

  it("has no storage limit off the cloud", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    attachmentTable.set(
      "attachment_0",
      attachmentRow({ id: "attachment_0", size: 100_000_000 }),
    );

    const response = await POST(uploadRequest(pdfFile()));

    expect(response.status).toBe(201);
  });
});
