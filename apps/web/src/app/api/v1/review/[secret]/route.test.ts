/**
 * Contract tests for `GET /api/v1/review/:secret`, the read the public review
 * page renders from. They assert on responses only, never on how the handler
 * reaches them.
 */

import { fingerprintReviewerEmail } from "@/app/_domains/project";
import { signEmailConfirmation } from "@/app/_domains/project/_helpers/email-confirmation-link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  blockRateLimit,
  commentRow,
  readAttachmentRow,
  CREATED_AT,
  FEEDBACK_ID,
  feedbackRow,
  OTHER_REVIEWER_ID,
  OTHER_REVIEWER_NAME,
  ORGANIZATION_ID,
  ORGANIZATION_NAME,
  OTHER_REVIEWER_SECRET,
  otherReviewerRow,
  resetReviewApiDoubles,
  reviewerRow,
  REVIEWER_SECRET,
  REVIEWER_ID,
  REVIEWER_NAME,
  reviewApiTables,
  reviewRequest,
  reviewRouteParams,
  reviewUrl,
  SCREENSHOT_KEY,
  SHARE_LINK_SECRET_HASH,
  signedUrl,
  storageDouble,
  VIDEO_FILE_KEY,
  VIDEO_ID,
  VIDEO_POSTER_KEY,
  VIDEO_TITLE,
  videoRow,
} from "../_helpers/review-api-test-doubles";

vi.mock("@workspace/db", async () => {
  const { reviewApiPrisma } =
    await import("../_helpers/review-api-test-doubles");
  return { prisma: reviewApiPrisma };
});

vi.mock("@/server/storage", async () => {
  const { storageDouble } = await import("../_helpers/review-api-test-doubles");
  return { createStorage: () => storageDouble };
});

const { GET } = await import("./route");

function readReview(
  init: Parameters<typeof reviewRequest>[1] = {},
  secret?: string,
) {
  return GET(
    reviewRequest(reviewUrl("", secret), init),
    reviewRouteParams({}, secret),
  );
}

type ReviewBody = {
  video: { posterUrl: string | null };
  feedback: { id: string }[];
  reviewer: { id: string; name: string } | null;
};

async function bodyOf(response: Response) {
  return (await response.json()) as ReviewBody;
}

const videoBlock = {
  id: VIDEO_ID,
  title: VIDEO_TITLE,
  durationMs: 83_000,
  width: 1920,
  height: 1080,
  annotationsOpen: true,
  playbackUrl: signedUrl(VIDEO_FILE_KEY),
  posterUrl: signedUrl(VIDEO_POSTER_KEY),
};

const askedCard = {
  state: "asked",
  email: null,
  pendingEmail: null,
  addedByOrganization: false,
  sendsEmails: true,
};

const linkNotFound = {
  error: "This link no longer works.",
  code: "link_not_found",
};

describe("GET /api/v1/review/:secret", () => {
  beforeEach(() => {
    resetReviewApiDoubles();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns the Video with a playback URL signed for one hour", async () => {
    const response = await readReview();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      video: videoBlock,
      feedback: [],
      reviewer: {
        id: REVIEWER_ID,
        name: REVIEWER_NAME,
        emailCard: askedCard,
      },
      organization: { name: ORGANIZATION_NAME },
      sendsReviewerEmails: true,
      emailConfirmation: null,
    });
  });

  it("answers a null poster URL when the Video has no Poster", async () => {
    reviewApiTables.videos = [videoRow({ posterAsset: null })];

    const response = await readReview();

    const body = await bodyOf(response);
    expect(body.video.posterUrl).toBeNull();
  });

  it("lists every Feedback with its video Selection, Reviewer and signed Screenshot", async () => {
    reviewApiTables.reviewers.push(otherReviewerRow());
    reviewApiTables.feedbacks = [
      feedbackRow({
        screenshotId: "asset_1",
        screenshot: { key: SCREENSHOT_KEY },
      }),
      feedbackRow({
        id: "feedback_2",
        reviewerId: OTHER_REVIEWER_ID,
        reviewer: { id: OTHER_REVIEWER_ID, name: OTHER_REVIEWER_NAME },
        status: "resolved",
        description: "Transition too slow",
        startMs: 10_000,
        endMs: 12_500,
        frameX: 0.1,
        frameY: 0.2,
        frameWidth: 0.3,
        frameHeight: 0.4,
      }),
      feedbackRow({
        id: "feedback_3",
        status: "archived",
        description: "Music is too loud",
        startMs: 0,
        frameX: null,
        frameY: null,
      }),
    ];

    const response = await readReview();

    const body = await bodyOf(response);
    expect(body.feedback).toEqual([
      {
        id: FEEDBACK_ID,
        status: "new",
        comment: "The logo jumps here",
        pageUrl: null,
        clickX: null,
        clickY: null,
        selector: null,
        screenshotUrl: signedUrl(SCREENSHOT_KEY),
        metadata: null,
        reviewer: { id: REVIEWER_ID, name: REVIEWER_NAME },
        createdAt: CREATED_AT.toISOString(),
        startMs: 41_500,
        endMs: null,
        point: { x: 0.25, y: 0.5 },
        area: null,
        replies: [],
      },
      {
        id: "feedback_2",
        status: "resolved",
        comment: "Transition too slow",
        pageUrl: null,
        clickX: null,
        clickY: null,
        selector: null,
        screenshotUrl: null,
        metadata: null,
        reviewer: { id: OTHER_REVIEWER_ID, name: OTHER_REVIEWER_NAME },
        createdAt: CREATED_AT.toISOString(),
        startMs: 10_000,
        endMs: 12_500,
        point: null,
        area: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 },
        replies: [],
      },
      {
        id: "feedback_3",
        status: "archived",
        comment: "Music is too loud",
        pageUrl: null,
        clickX: null,
        clickY: null,
        selector: null,
        screenshotUrl: null,
        metadata: null,
        reviewer: { id: REVIEWER_ID, name: REVIEWER_NAME },
        createdAt: CREATED_AT.toISOString(),
        startMs: 0,
        endMs: null,
        point: null,
        area: null,
        replies: [],
      },
    ]);
  });

  it("lists only the Feedback of this Video", async () => {
    reviewApiTables.feedbacks = [
      feedbackRow(),
      feedbackRow({ id: "feedback_page", videoId: null }),
      feedbackRow({ id: "feedback_other_video", videoId: "video_2" }),
    ];

    const response = await readReview();

    const body = await bodyOf(response);
    expect(body.feedback.map((item) => item.id)).toEqual([FEEDBACK_ID]);
  });

  it("carries the Replies under each Feedback, oldest first, with author and date", async () => {
    reviewApiTables.reviewers.push(otherReviewerRow());
    reviewApiTables.feedbacks = [
      feedbackRow(),
      feedbackRow({
        id: "feedback_2",
        reviewerId: OTHER_REVIEWER_ID,
        reviewer: { id: OTHER_REVIEWER_ID, name: OTHER_REVIEWER_NAME },
      }),
    ];
    reviewApiTables.comments = [
      commentRow({
        id: "comment_reviewer",
        body: "Still there in cut 3.",
        createdAt: new Date("2026-01-04T00:00:00.000Z"),
      }),
      commentRow({
        id: "comment_member",
        body: "Which second exactly?",
        createdAt: new Date("2026-01-03T00:00:00.000Z"),
        authorKind: "user",
        authorName: "Alex Martin",
        authorReviewer: null,
        authorUser: { name: "Alex Martin" },
      }),
      commentRow({
        id: "comment_other",
        feedbackId: "feedback_2",
        body: "Thanks.",
        authorName: OTHER_REVIEWER_NAME,
        authorReviewer: { name: OTHER_REVIEWER_NAME },
      }),
    ];

    const response = await readReview();

    const body = (await response.json()) as {
      feedback: { id: string; replies: unknown[] }[];
    };
    expect(body.feedback.map(({ id, replies }) => ({ id, replies }))).toEqual([
      {
        id: FEEDBACK_ID,
        replies: [
          {
            id: "comment_member",
            body: "Which second exactly?",
            createdAt: "2026-01-03T00:00:00.000Z",
            author: { kind: "team", name: "Alex Martin" },
            attachments: [],
          },
          {
            id: "comment_reviewer",
            body: "Still there in cut 3.",
            createdAt: "2026-01-04T00:00:00.000Z",
            author: { kind: "reviewer", name: REVIEWER_NAME },
            attachments: [],
          },
        ],
      },
      {
        id: "feedback_2",
        replies: [
          {
            id: "comment_other",
            body: "Thanks.",
            createdAt: CREATED_AT.toISOString(),
            author: { kind: "reviewer", name: OTHER_REVIEWER_NAME },
            attachments: [],
          },
        ],
      },
    ]);
  });

  it("never carries an Internal note", async () => {
    reviewApiTables.feedbacks = [feedbackRow()];
    reviewApiTables.comments = [
      commentRow({
        id: "comment_note",
        visibility: "internal",
        body: "Client is on an old build.",
        authorKind: "user",
        authorUser: { name: "Alex Martin" },
      }),
    ];

    const response = await readReview();

    const text = await response.text();
    expect(text).not.toContain("comment_note");
    expect(text).not.toContain("old build");
  });

  it("carries each Reply's Attachments, signed as a download, under every Feedback", async () => {
    reviewApiTables.reviewers.push(otherReviewerRow());
    reviewApiTables.feedbacks = [
      feedbackRow(),
      feedbackRow({
        id: "feedback_2",
        reviewerId: OTHER_REVIEWER_ID,
        reviewer: { id: OTHER_REVIEWER_ID, name: OTHER_REVIEWER_NAME },
      }),
    ];
    reviewApiTables.comments = [
      commentRow({
        id: "comment_member",
        feedbackId: "feedback_2",
        body: "",
        authorKind: "user",
        authorName: "Alex Martin",
        authorReviewer: null,
        authorUser: { name: "Alex Martin" },
        attachments: [
          readAttachmentRow("attachment_1", {
            commentId: "comment_member",
            filename: "cut-3.png",
            contentType: "image/png",
            size: 52_000,
          }),
        ],
      }),
    ];

    // Read by the Reviewer of the first Feedback: another's Replies show too.
    const response = await readReview();

    const body = (await response.json()) as {
      feedback: {
        id: string;
        replies: { body: string; attachments: unknown[] }[];
      }[];
    };
    expect(body.feedback[1]?.replies).toEqual([
      expect.objectContaining({
        body: "",
        attachments: [
          {
            id: "attachment_1",
            filename: "cut-3.png",
            contentType: "image/png",
            size: 52_000,
            url: signedUrl(`attachments/${ORGANIZATION_ID}/attachment_1/file`),
          },
        ],
      }),
    ]);
    expect(storageDouble.getSignedUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        key: `attachments/${ORGANIZATION_ID}/attachment_1/file`,
      }),
      3600,
      { download: { filename: "cut-3.png", contentType: "image/png" } },
    );
  });

  it("never carries the Attachments of an Internal note", async () => {
    reviewApiTables.feedbacks = [feedbackRow()];
    reviewApiTables.comments = [
      commentRow({
        id: "comment_note",
        visibility: "internal",
        body: "Raw export for the team.",
        authorKind: "user",
        authorUser: { name: "Alex Martin" },
        attachments: [
          readAttachmentRow("attachment_internal", {
            commentId: "comment_note",
            filename: "raw-export.csv",
            contentType: "text/csv",
          }),
        ],
      }),
    ];

    const response = await readReview();

    const text = await response.text();
    expect(text).not.toContain("attachment_internal");
    expect(text).not.toContain("raw-export.csv");
  });

  it("signs a Reply written through an API token with the Organization's name", async () => {
    reviewApiTables.feedbacks = [feedbackRow()];
    reviewApiTables.comments = [
      commentRow({
        authorKind: "api",
        authorName: "Release bot",
        authorReviewer: null,
      }),
    ];

    const response = await readReview();

    const body = (await response.json()) as {
      feedback: { replies: { author: unknown }[] }[];
    };
    expect(body.feedback[0]?.replies[0]?.author).toEqual({
      kind: "team",
      name: ORGANIZATION_NAME,
    });
    expect(JSON.stringify(body)).not.toContain("Release bot");
  });

  it("carries the Replies while annotations are closed", async () => {
    reviewApiTables.videos = [videoRow({ annotationsOpen: false })];
    reviewApiTables.feedbacks = [feedbackRow()];
    reviewApiTables.comments = [commentRow()];

    const response = await readReview();

    const body = (await response.json()) as {
      feedback: { replies: unknown[] }[];
    };
    expect(body.feedback[0]?.replies).toHaveLength(1);
  });

  it("answers 404 link_not_found for an unknown secret", async () => {
    const response = await readReview({}, "not_a_known_secret");

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual(linkNotFound);
  });

  it("answers 404 link_not_found once the link was replaced", async () => {
    reviewApiTables.videos = [videoRow({ shareTokenHash: "a_newer_hash" })];

    const response = await readReview();

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual(linkNotFound);
  });

  it("answers 404 link_not_found while the Video is still uploading", async () => {
    reviewApiTables.videos = [videoRow({ state: "uploading" })];

    const response = await readReview();

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual(linkNotFound);
  });

  it("names the caller's Reviewer when the header matches one of this Video", async () => {
    reviewApiTables.reviewers.push(otherReviewerRow());

    const response = await readReview({
      reviewerSecret: OTHER_REVIEWER_SECRET,
    });

    const body = await bodyOf(response);
    expect(body.reviewer).toEqual({
      id: OTHER_REVIEWER_ID,
      name: OTHER_REVIEWER_NAME,
      emailCard: askedCard,
    });
  });

  it("records that the caller's Reviewer came through this Share link, and no other Reviewer", async () => {
    // Stamped by the link a new one revoked: emails to them are held.
    reviewApiTables.reviewers = [
      reviewerRow({ videoShareTokenHash: "revoked_link_hash" }),
      otherReviewerRow({ videoShareTokenHash: "revoked_link_hash" }),
    ];

    await readReview();

    expect(reviewApiTables.reviewers[0]?.videoShareTokenHash).toBe(
      SHARE_LINK_SECRET_HASH,
    );
    expect(reviewApiTables.reviewers[1]?.videoShareTokenHash).toBe(
      "revoked_link_hash",
    );
  });

  it("answers a null Reviewer without the header", async () => {
    const response = await readReview({ reviewerSecret: null });

    expect(response.status).toBe(200);
    const body = await bodyOf(response);
    expect(body.reviewer).toBeNull();
  });

  it("answers a null Reviewer for an unknown secret in the header", async () => {
    const response = await readReview({ reviewerSecret: "unknown_secret" });

    expect(response.status).toBe(200);
    const body = await bodyOf(response);
    expect(body.reviewer).toBeNull();
  });

  it("answers a null Reviewer for a Reviewer of another Video", async () => {
    reviewApiTables.reviewers = [otherReviewerRow({ videoId: "video_2" })];

    const response = await readReview({
      reviewerSecret: OTHER_REVIEWER_SECRET,
    });

    const body = await bodyOf(response);
    expect(body.reviewer).toBeNull();
  });

  it("answers 429 with the retry headers once the read limit is spent", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    blockRateLimit();

    const response = await readReview();

    expect(response.status).toBe(429);
    expect(Object.fromEntries(response.headers)).toMatchObject({
      "retry-after": "1800",
      "x-ratelimit-limit": "1000",
      "x-ratelimit-remaining": "0",
      "x-ratelimit-reset": String(
        Math.floor(new Date("2026-01-01T00:30:00.000Z").getTime() / 1000),
      ),
    });
    await expect(response.json()).resolves.toEqual({
      error: "Rate limit exceeded. Retry after 1800 seconds.",
      code: "rate_limited",
    });
  });
});

describe("GET /api/v1/review/:secret, the Replies by email card", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
    resetReviewApiDoubles();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  function readWithQuery(
    query: string,
    init: Parameters<typeof reviewRequest>[1] = {},
  ) {
    return GET(
      reviewRequest(`${reviewUrl()}?${query}`, init),
      reviewRouteParams(),
    );
  }

  function confirmationQuery(reviewerId: string, pendingEmail: string) {
    const confirm = signEmailConfirmation({ reviewerId, pendingEmail });
    return `reviewer=${reviewerId}&confirm=${confirm}`;
  }

  it.each([
    ["waiting", { pendingEmail: "jane@client.example" }],
    [
      "confirmed",
      { email: "jane@client.example", emailConfirmedAt: CREATED_AT },
    ],
    [
      "changed",
      {
        email: "jane@client.example",
        emailConfirmedAt: CREATED_AT,
        pendingEmail: "jane@new.example",
      },
    ],
  ])("carries the %s state for the calling Reviewer", async (state, row) => {
    reviewApiTables.reviewers = [reviewerRow(row)];

    const body = (await (await readReview()).json()) as {
      reviewer: { emailCard: { state: string } };
    };

    expect(body.reviewer.emailCard.state).toBe(state);
  });

  it("carries the stopped state for an address that used the Stop link", async () => {
    reviewApiTables.reviewers = [
      reviewerRow({
        email: "jane@client.example",
        stoppedEmailFingerprints: [
          fingerprintReviewerEmail("jane@client.example"),
        ],
      }),
    ];

    const body = (await (await readReview()).json()) as {
      reviewer: { emailCard: { state: string; addedByOrganization: boolean } };
    };

    expect(body.reviewer.emailCard).toMatchObject({
      state: "stopped",
      addedByOrganization: true,
    });
  });

  it("says when the Project sends no email to Reviewers", async () => {
    reviewApiTables.reviewers = [
      reviewerRow({
        project: {
          notifyReviewerOnReply: false,
          notifyReviewerOnResolved: false,
        },
      }),
    ];

    const body = (await (await readReview()).json()) as {
      reviewer: { emailCard: { sendsEmails: boolean } };
    };

    expect(body.reviewer.emailCard.sendsEmails).toBe(false);
  });

  it("never carries another Reviewer's address", async () => {
    reviewApiTables.reviewers.push(
      otherReviewerRow({
        email: "heron@client.example",
        pendingEmail: "heron@new.example",
      }),
    );
    reviewApiTables.feedbacks = [
      feedbackRow({
        id: "feedback_2",
        reviewerId: OTHER_REVIEWER_ID,
        reviewer: { id: OTHER_REVIEWER_ID, name: OTHER_REVIEWER_NAME },
      }),
    ];

    for (const reviewerSecret of [REVIEWER_SECRET, null]) {
      const text = await (await readReview({ reviewerSecret })).text();
      expect(text).not.toContain("heron@");
    }
  });

  it("shows which address a live confirmation link would confirm, and confirms nothing", async () => {
    reviewApiTables.reviewers = [
      reviewerRow({
        pendingEmail: "jane@client.example",
        pendingEmailRequestedAt: new Date(),
      }),
    ];

    const response = await readWithQuery(
      confirmationQuery(REVIEWER_ID, "jane@client.example"),
    );

    const body = (await response.json()) as { emailConfirmation: unknown };
    expect(body.emailConfirmation).toEqual({ email: "jane@client.example" });
    expect(reviewApiTables.reviewers[0]).toMatchObject({
      email: null,
      pendingEmail: "jane@client.example",
    });
  });

  it("shows the confirmation to a browser that is not the Reviewer, without making it the Reviewer", async () => {
    reviewApiTables.reviewers = [
      reviewerRow({
        pendingEmail: "jane@client.example",
        pendingEmailRequestedAt: new Date(),
      }),
    ];

    const response = await readWithQuery(
      confirmationQuery(REVIEWER_ID, "jane@client.example"),
      { reviewerSecret: null },
    );

    const body = (await response.json()) as {
      reviewer: unknown;
      emailConfirmation: unknown;
    };
    expect(body.reviewer).toBeNull();
    expect(body.emailConfirmation).toEqual({ email: "jane@client.example" });
  });

  it.each([
    ["a replaced address", REVIEWER_ID, "first@client.example"],
    ["a Reviewer of another Video", OTHER_REVIEWER_ID, "jane@client.example"],
  ])("answers invalid for a link to %s", async (_case, reviewerId, address) => {
    reviewApiTables.reviewers = [
      reviewerRow({
        pendingEmail: "jane@client.example",
        pendingEmailRequestedAt: new Date(),
      }),
      otherReviewerRow({
        videoId: "video_2",
        pendingEmail: "jane@client.example",
        pendingEmailRequestedAt: new Date(),
      }),
    ];

    const response = await readWithQuery(
      confirmationQuery(reviewerId, address),
    );

    const body = (await response.json()) as { emailConfirmation: unknown };
    expect(body.emailConfirmation).toBe("invalid");
  });
});
