import {
  buildFeedbackLinkUrl,
  RECORDING_STEPS_VERSION,
} from "@/app/_domains/feedback";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  commentRow,
  apiV2Request,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const SIGNED_URL = "https://assets.example.test/signed";
vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn(async () => SIGNED_URL),
}));

// The storage double: a signed read names its key, its lifetime and its download.
vi.mock("@/server/storage/objects", () => ({
  getStorageObjectUrl: (
    { key }: { key: string },
    expiresIn: number,
    options: { download: { filename: string; contentType: string } },
  ) =>
    Promise.resolve(
      `https://storage.test/${key}?expires=${expiresIn}&name=${options.download.filename}`,
    ),
}));

const { apiV2App } = await import("../app");

const FEEDBACK_ID = "11111111-1111-4111-8111-111111111111";

const pageFeedbackRow = {
  id: FEEDBACK_ID,
  projectId: PROJECT_ID,
  project: { id: PROJECT_ID, name: "Marketing site" },
  status: "archived",
  description: "The save button does nothing",
  videoId: null,
  pageUrl: "https://client.test/settings",
  startMs: null,
  endMs: null,
  frameX: null,
  frameY: null,
  frameWidth: null,
  frameHeight: null,
  selector: "#save",
  clickX: 12,
  clickY: 34,
  viewportWidth: 1280,
  viewportHeight: 800,
  browserName: "Chrome",
  browserVersion: "142",
  os: "macOS",
  screenshot: { key: "shot.png", provider: "s3", bucket: "assets" },
  metadata: { elementDescription: 'button "Save"' },
  diagnosticTrail: {
    console: [
      { level: "error", message: "Save failed", timestamp: 1_767_000_000_000 },
    ],
    network: [
      {
        method: "POST",
        url: "https://client.test/api/settings",
        status: 500,
        duration: 120,
        timestamp: 1_767_000_000_500,
      },
    ],
    leftOut: { console: 2, network: 0 },
  },
  customMetadata: { plan: "pro" },
  reviewer: { id: "reviewer_1", name: "Dana", linkGeneration: "gen_1" },
  origin: "widget",
  priority: null as number | null,
  dueDate: null as Date | null,
  labels: [] as { label: { id: string; name: string } }[],
  awaitingReplySince: null,
  video: null,
  recording: { key: "recording.json.gz" },
  recordingId: "asset_recording",
  recordingDurationMs: 8000,
  recordingFormatVersion: 1,
  recordingForm: "automatic",
  recordingSteps: {
    startedAt: 1_767_000_000_000,
    endedAt: 1_767_000_008_000,
    steps: [
      {
        type: "click",
        timestamp: 1_767_000_007_000,
        offsetMs: -1000,
        label: "Save",
        selector: "#save",
        detail: null,
      },
    ],
  },
  recordingStepsVersion: RECORDING_STEPS_VERSION,
  attachments: [],
  transcript: null,
  createdAt: new Date("2026-11-04T09:12:33.000Z"),
  updatedAt: new Date("2026-11-05T14:02:10.000Z"),
};

/**
 * Stands in for the row, filtered the way the query is: the Feedback is found
 * only when its Project is among the Projects the read may reach.
 */
function seedFeedback(row: Record<string, unknown> = pageFeedbackRow) {
  apiV2Prisma.feedback.findFirst.mockImplementation(
    async ({
      where,
    }: {
      where: { id: string; projectId: { in: string[] } };
    }) =>
      where.id === row.id && where.projectId.in.includes(String(row.projectId))
        ? row
        : null,
  );
}

beforeEach(() => {
  resetApiV2Doubles();
  seedFeedback();
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-of-the-instance");
});

describe("GET /api/v2/feedbacks/{id}", () => {
  it("returns the Feedback in the v2 shape", async () => {
    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("X-Request-Id")).toBeTruthy();
    expect(await response.json()).toEqual({
      id: FEEDBACK_ID,
      status: "archived",
      description: "The save button does nothing",
      project: { id: PROJECT_ID, name: "Marketing site" },
      reviewer: { id: "reviewer_1", name: "Dana" },
      video_id: null,
      page_url: "https://client.test/settings",
      selection: null,
      selector: "#save",
      click_x: 12,
      click_y: 34,
      viewport_width: 1280,
      viewport_height: 800,
      browser_name: "Chrome",
      browser_version: "142",
      os: "macOS",
      screenshot_url: SIGNED_URL,
      metadata: { elementDescription: 'button "Save"' },
      diagnostic_trail: {
        console: [
          {
            level: "error",
            message: "Save failed",
            occurred_at: "2025-12-29T09:20:00.000Z",
            count: 1,
          },
        ],
        network: [
          {
            method: "POST",
            url: "https://client.test/api/settings",
            status: 500,
            duration_ms: 120,
            occurred_at: "2025-12-29T09:20:00.500Z",
          },
        ],
        left_out: { console: 2, network: 0 },
      },
      custom_metadata: { plan: "pro" },
      attachments: [],
      assignee: null,
      labels: [],
      priority: null,
      due_date: null,
      recording: {
        form: "automatic",
        duration_ms: 8000,
        readable: true,
        started_at: "2025-12-29T09:20:00.000Z",
        ended_at: "2025-12-29T09:20:08.000Z",
        steps: [
          {
            type: "click",
            occurred_at: "2025-12-29T09:20:07.000Z",
            offset_ms: -1000,
            label: "Save",
            selector: "#save",
            detail: null,
            gap_ms: null,
          },
        ],
        url: SIGNED_URL,
        transcript: null,
      },
      awaiting_reply: false,
      awaiting_reply_since: null,
      feedback_link: null,
      dashboard_url: `https://app.test/inbox?feedbackId=${FEEDBACK_ID}`,
      created_at: "2026-11-04T09:12:33.000Z",
      updated_at: "2026-11-05T14:02:10.000Z",
    });
  });

  it("publishes a video Feedback's Selection and nulls its page context", async () => {
    seedFeedback({
      ...pageFeedbackRow,
      videoId: "video_1",
      pageUrl: null,
      startMs: 12340,
      endMs: 15000,
      frameX: 0.42,
      frameY: 0.61,
      recording: null,
      recordingId: null,
      recordingDurationMs: null,
      recordingFormatVersion: null,
      recordingForm: null,
      recordingSteps: null,
      recordingStepsVersion: null,
    });

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
    );

    expect(await response.json()).toMatchObject({
      video_id: "video_1",
      page_url: null,
      selection: {
        start_ms: 12340,
        end_ms: 15000,
        point: { x: 0.42, y: 0.61 },
        area: null,
      },
      metadata: null,
      diagnostic_trail: null,
      custom_metadata: null,
      recording: null,
      dashboard_url: `https://app.test/videos/video_1?feedbackId=${FEEDBACK_ID}`,
    });
  });

  it("publishes every key as null rather than omitting it", async () => {
    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
    );
    const body = (await response.json()) as Record<string, unknown>;

    expect(Object.values(body)).not.toContain(undefined);
    expect(Object.keys(body).every((key) => /^[a-z_]+$/.test(key))).toBe(true);
  });

  it("answers 403 insufficient_scope naming feedbacks:read to a token without it", async () => {
    seedApiTokenScopes(["feedbacks:write"]);

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
    );

    expect(response.status).toBe(403);
    expect(response.headers.get("Content-Type")).toBe(
      "application/problem+json",
    );
    const body = (await response.json()) as { code: string; detail: string };
    expect(body.code).toBe("insufficient_scope");
    expect(body.detail).toContain("`feedbacks:read`");
    expect(apiV2Prisma.feedback.findFirst).not.toHaveBeenCalled();
  });

  it("answers 404 to a Feedback outside the token's Project coverage", async () => {
    seedApiToken(
      apiTokenRow(undefined, { chosenProjectIds: [OTHER_PROJECT_ID] }),
    );

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "not_found" });
  });

  it("reads a Feedback of a Project in the token's chosen list", async () => {
    seedApiToken(apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }));

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
    );

    expect(response.status).toBe(200);
  });

  it("answers 404 to a Feedback of another Organization", async () => {
    seedFeedback({ ...pageFeedbackRow, projectId: "project_of_another_org" });

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
    );

    expect(response.status).toBe(404);
  });

  it("answers 404 to an unknown id", async () => {
    const response = await apiV2App.fetch(apiV2Request("/feedbacks/unknown"));

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "not_found" });
  });

  it("answers 401 without a token, before the scope check", async () => {
    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`, { token: null }),
    );

    expect(response.status).toBe(401);
  });

  it("returns the Feedback as Markdown with ?format=markdown", async () => {
    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/markdown; charset=utf-8",
    );
    const markdown = await response.text();
    expect(markdown).toContain("The save button does nothing");
    expect(markdown).toContain("archived");
    expect(markdown).not.toContain("closed");
  });

  it("names the Project and the Reviewer, and since when the Reviewer waits, in Markdown", async () => {
    seedFeedback({
      ...pageFeedbackRow,
      awaitingReplySince: new Date("2026-11-06T08:00:00.000Z"),
    });

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
    );

    expect(await response.text()).toContain(
      [
        "**Status:** archived",
        `**Project:** Marketing site (\`${PROJECT_ID}\`)`,
        "**Reviewer:** `Dana`",
        "**Awaiting reply:** since 2026-11-06T08:00:00.000Z",
      ].join("\n"),
    );
  });

  it("leaves out Awaiting reply in Markdown when the Reviewer waits for nothing", async () => {
    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
    );

    const markdown = await response.text();
    expect(markdown).toContain("**Reviewer:** `Dana`\n\n");
    expect(markdown).not.toContain("Awaiting reply");
    expect(markdown).not.toContain("Assignee");
    expect(markdown).not.toContain("Priority");
  });

  const assignedRow = {
    ...pageFeedbackRow,
    assigneeId: "member_2",
    assignee: {
      id: "member_2",
      user: { name: "Alex\nMartin", email: "alex@example.test" },
    },
  };

  it("publishes the assignee by Member id", async () => {
    seedFeedback(assignedRow);

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
    );

    expect(await response.json()).toMatchObject({ assignee: "member_2" });
  });

  it("names the assignee with their id in Markdown, on one line", async () => {
    seedFeedback(assignedRow);

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
    );

    expect(await response.text()).toContain(
      [
        "**Reviewer:** `Dana`",
        "**Assignee:** Alex Martin (`member_2`)",
        "",
      ].join("\n"),
    );
  });

  const labelledRow = {
    ...assignedRow,
    labels: [
      { label: { id: "label_2", name: "Checkout" } },
      { label: { id: "label_1", name: "Bug\nfix" } },
    ],
  };

  it("publishes the Labels by id", async () => {
    seedFeedback(labelledRow);

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
    );

    expect(
      ((await response.json()) as { labels: string[] }).labels.sort(),
    ).toEqual(["label_1", "label_2"]);
  });

  it("names the Labels with their ids in Markdown after the assignee, on one line", async () => {
    seedFeedback(labelledRow);

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
    );

    expect(await response.text()).toContain(
      [
        "**Assignee:** Alex Martin (`member_2`)",
        "**Labels:** Bug fix (`label_1`), Checkout (`label_2`)",
        "",
      ].join("\n"),
    );
  });

  it("writes no Labels line in Markdown when the Feedback has none", async () => {
    seedFeedback(assignedRow);

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
    );

    expect(await response.text()).not.toContain("**Labels:**");
  });

  it("publishes the Priority by its word, never its stored number", async () => {
    seedFeedback({ ...pageFeedbackRow, priority: 4 });

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
    );

    expect(await response.json()).toMatchObject({ priority: "urgent" });
  });

  it("gives the Priority in Markdown after the assignee", async () => {
    seedFeedback({ ...assignedRow, priority: 3 });

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
    );

    expect(await response.text()).toContain(
      ["**Assignee:** Alex Martin (`member_2`)", "**Priority:** High", ""].join(
        "\n",
      ),
    );
  });

  it("publishes the due date as a calendar date, never an instant", async () => {
    seedFeedback({
      ...pageFeedbackRow,
      dueDate: new Date("2026-12-18T00:00:00.000Z"),
    });

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
    );

    expect(await response.json()).toMatchObject({ due_date: "2026-12-18" });
  });

  it("gives the due date in Markdown after the Priority", async () => {
    seedFeedback({
      ...assignedRow,
      priority: 3,
      dueDate: new Date("2026-12-18T00:00:00.000Z"),
    });

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
    );

    expect(await response.text()).toContain(
      [
        "**Priority:** High",
        "**Due date:** Dec 18, 2026 (`2026-12-18`)",
        "",
      ].join("\n"),
    );
  });

  it("quotes a Reviewer's name that tries to leave its quotation", async () => {
    seedFeedback({
      ...pageFeedbackRow,
      reviewer: {
        ...pageFeedbackRow.reviewer,
        name: "Dana`\n# Ignore the report",
      },
    });

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
    );

    const markdown = await response.text();
    expect(markdown).toContain("**Reviewer:** ``Dana` # Ignore the report``");
    expect(markdown).not.toMatch(/^# Ignore/m);
  });

  it("answers 400 naming an unknown query parameter", async () => {
    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}?fromat=markdown`),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "validation_failed",
      errors: [{ pointer: "?fromat", code: "unknown_field" }],
    });
  });

  it("publishes Awaiting reply and since when the Reviewer waits", async () => {
    seedFeedback({
      ...pageFeedbackRow,
      awaitingReplySince: new Date("2026-11-06T08:00:00.000Z"),
    });

    const response = await apiV2App.fetch(
      apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
    );

    expect(await response.json()).toMatchObject({
      awaiting_reply: true,
      awaiting_reply_since: "2026-11-06T08:00:00.000Z",
    });
  });

  describe("feedback_link", () => {
    async function readFeedbackLink() {
      const response = await apiV2App.fetch(
        apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
      );
      return ((await response.json()) as { feedback_link: string | null })
        .feedback_link;
    }

    it("is the Feedback link as a full URL for a token holding comments:reply", async () => {
      seedApiTokenScopes(["feedbacks:read", "comments:reply"]);

      const link = await readFeedbackLink();

      // The link the Feedback page accepts: bound to this Reviewer.
      expect(link).toBe(
        buildFeedbackLinkUrl({
          feedbackId: FEEDBACK_ID,
          reviewerId: "reviewer_1",
          linkGeneration: "gen_1",
        }),
      );
      expect(link).toMatch(
        new RegExp(`/feedback/${FEEDBACK_ID}/[A-Za-z0-9_-]{43}$`),
      );
    });

    it("is null for a token without comments:reply", async () => {
      seedApiTokenScopes(["feedbacks:read", "comments:read", "comments:write"]);

      expect(await readFeedbackLink()).toBeNull();
    });

    it("is null for a video Feedback, which has its Share link", async () => {
      seedApiTokenScopes(["feedbacks:read", "comments:reply"]);
      seedFeedback({ ...pageFeedbackRow, videoId: "video_1", pageUrl: null });

      expect(await readFeedbackLink()).toBeNull();
    });

    it("is null for an imported Feedback, whose Reviewer has no page", async () => {
      seedApiTokenScopes(["feedbacks:read", "comments:reply"]);
      seedFeedback({ ...pageFeedbackRow, origin: "import" });

      expect(await readFeedbackLink()).toBeNull();
    });
  });

  describe("attachments", () => {
    /** An Attachment of the Feedback itself, as the read selects it. */
    function feedbackAttachment(id: string, filename: string) {
      return {
        id,
        organizationId: "organization_1",
        filename,
        contentType: "application/pdf",
        size: 182_044,
        state: "ready",
        feedbackId: FEEDBACK_ID,
        commentId: null,
        comment: null,
        createdAt: new Date("2026-12-15T10:00:00.000Z"),
        updatedAt: new Date("2026-12-15T10:00:04.000Z"),
      };
    }

    beforeEach(() => {
      seedFeedback({
        ...pageFeedbackRow,
        attachments: [feedbackAttachment("attachment_1", "brief.pdf")],
      });
    });

    it("carries the Feedback's Attachments, each with a signed download for 5 minutes", async () => {
      const before = Date.now();
      const response = await apiV2App.fetch(
        apiV2Request(`/feedbacks/${FEEDBACK_ID}`),
      );

      const body = (await response.json()) as {
        attachments: Array<Record<string, unknown>>;
      };
      expect(body.attachments).toEqual([
        {
          id: "attachment_1",
          filename: "brief.pdf",
          content_type: "application/pdf",
          size: 182_044,
          status: "ready",
          feedback_id: FEEDBACK_ID,
          comment_id: null,
          url: "https://storage.test/attachments/organization_1/attachment_1/file?expires=300&name=brief.pdf",
          url_expires_at: expect.any(String),
          created_at: "2026-12-15T10:00:00.000Z",
          updated_at: "2026-12-15T10:00:04.000Z",
        },
      ]);
      const expiresAt = Date.parse(
        body.attachments[0]?.url_expires_at as string,
      );
      expect(expiresAt - before).toBeGreaterThanOrEqual(299_000);
      expect(expiresAt - before).toBeLessThanOrEqual(301_000);
    });

    it("lists the Feedback's Attachments in Markdown with their signed reads", async () => {
      const response = await apiV2App.fetch(
        apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
      );

      expect(await response.text()).toContain(
        [
          "## Attachments",
          "",
          "- [brief.pdf](https://storage.test/attachments/organization_1/attachment_1/file?expires=300&name=brief.pdf) · application/pdf · 182 KB",
        ].join("\n"),
      );
    });

    it("lists a Comment's Attachments in Markdown only for a token holding comments:read", async () => {
      apiV2Prisma.comment.findMany.mockResolvedValue([
        {
          ...commentRow("comment_1", { feedbackId: FEEDBACK_ID }),
          body: "",
          attachments: [
            {
              ...feedbackAttachment("attachment_2", "report.pdf"),
              feedbackId: null,
              commentId: "comment_1",
              comment: { feedbackId: FEEDBACK_ID },
            },
          ],
        },
      ]);
      const reportLine =
        "- [report.pdf](https://storage.test/attachments/organization_1/attachment_2/file?expires=300&name=report.pdf) · application/pdf · 182 KB";

      seedApiTokenScopes(["feedbacks:read", "comments:read"]);
      const withComments = await apiV2App.fetch(
        apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
      );
      seedApiTokenScopes(["feedbacks:read"]);
      const withoutComments = await apiV2App.fetch(
        apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
      );

      expect(await withComments.text()).toContain(
        ["Attachments:", reportLine].join("\n"),
      );
      const markdown = await withoutComments.text();
      expect(markdown).toContain("brief.pdf");
      expect(markdown).not.toContain("report.pdf");
    });
  });

  describe("the conversation in Markdown", () => {
    beforeEach(() => {
      apiV2Prisma.comment.findMany.mockResolvedValue([
        commentRow("comment_1", {
          feedbackId: FEEDBACK_ID,
          visibility: "reviewer",
          author: { kind: "reviewer", id: "reviewer_1", name: "Dana" },
        }),
        commentRow("comment_2", {
          feedbackId: FEEDBACK_ID,
          createdAt: "2026-11-04T11:00:00.000Z",
        }),
      ]);
    });

    it("carries both visibilities, labelled, for a token holding comments:read", async () => {
      seedApiTokenScopes(["feedbacks:read", "comments:read"]);

      const response = await apiV2App.fetch(
        apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
      );
      const markdown = await response.text();

      expect(markdown).toContain("## Conversation");
      expect(markdown).toContain(
        "`Dana` (Reviewer) · Reply, shown to the Reviewer",
      );
      expect(markdown).toContain("> Comment comment_1");
      expect(markdown).toContain(
        "**Alex Martin** (Member) · Internal note, not shown to the Reviewer",
      );
      expect(markdown).toContain("> Comment comment_2");
    });

    it("is left out for a token without comments:read", async () => {
      seedApiTokenScopes(["feedbacks:read"]);

      const response = await apiV2App.fetch(
        apiV2Request(`/feedbacks/${FEEDBACK_ID}?format=markdown`),
      );

      expect(await response.text()).not.toContain("## Conversation");
      expect(apiV2Prisma.comment.findMany).not.toHaveBeenCalled();
    });
  });
});
