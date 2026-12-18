/**
 * Characterization tests: they pin what an installed widget observes today
 * (status, JSON body, headers) on `GET /api/v1/widget/config`, so the step 5
 * move to services behind the route boundary can be proven byte-compatible.
 * They assert on responses only, never on how the handler reaches them.
 *
 * A test here that has to change is a broken contract, not a test to update:
 * widgets already installed on customer sites cannot be forced to update.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  browserHeldReviewerRow,
  EXTRA_ORIGIN,
  EXTRA_ORIGIN_HOST,
  blockRateLimit,
  fillRateLimit,
  OPEN_ORIGIN,
  OPEN_ORIGIN_HOST,
  ORGANIZATION_ID,
  PROJECT_ID,
  projectRow,
  rateLimitTable,
  resetWidgetApiDoubles,
  reviewerRow,
  subscriptionRow,
  widgetApiPrisma,
  widgetRequest,
} from "../../feedback/_helpers/widget-api-test-doubles";

vi.mock("@workspace/db", async () => {
  const { widgetApiPrisma } =
    await import("../../feedback/_helpers/widget-api-test-doubles");
  return { prisma: widgetApiPrisma };
});

// The end of v1 dated, to prove the Widget's routes never announce it.
vi.mock("@/app/_constants/api-v1-deprecation", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getApiV1Deprecation: () => ({
    deprecatedAt: new Date("2027-01-12T00:00:00.000Z"),
    sunsetAt: new Date("2028-01-12T00:00:00.000Z"),
  }),
}));

const { GET } = await import("./route");
const { rateLimitKey } = await import("@/server/rate-limit/check-rate-limit");

const ROUTE_URL = "https://app.test/api/v1/widget/config";

// What the config gained for Open origins, for the Reviewer of the default
// token on the Project's own domain, which nothing opens.
const CALLER_ON_A_CLOSED_ORIGIN = {
  openOrigin: false,
  reviewer: "accepted",
};

function configRequest(overrides = {}) {
  return widgetRequest(ROUTE_URL, { method: "GET", ...overrides });
}

beforeEach(() => {
  resetWidgetApiDoubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/v1/widget/config", () => {
  it("refuses an unknown project identifier", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(null);

    const response = await GET(configRequest());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
  });

  it("refuses a request with no project identifier at all", async () => {
    const response = await GET(configRequest({ apiKey: null }));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(widgetApiPrisma.project.findFirst).not.toHaveBeenCalled();
  });

  it("refuses an origin outside the project's registered domain", async () => {
    const response = await GET(configRequest({ origin: "https://evil.test" }));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("accepts an Extra origin of the Project", async () => {
    const response = await GET(configRequest({ origin: EXTRA_ORIGIN }));

    expect(response.status).toBe(200);
  });

  it("refuses an Extra origin once it is removed from the Project", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(
      projectRow({ extraOrigins: [] }),
    );

    const response = await GET(configRequest({ origin: EXTRA_ORIGIN }));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("accepts a host an Extra origin pattern matches, and no look-alike", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(
      projectRow({ extraOrigins: ["mysite-*.vercel.app"] }),
    );

    const preview = await GET(
      configRequest({ origin: "https://mysite-git-main.vercel.app" }),
    );
    const lookAlike = await GET(
      configRequest({ origin: "https://mysite-a.vercel.app.evil.com" }),
    );

    expect(preview.status).toBe(200);
    expect(lookAlike.status).toBe(403);
  });

  it("refuses a subdomain of an Extra origin, which is not implied", async () => {
    const response = await GET(
      configRequest({ origin: `https://pr-1.${EXTRA_ORIGIN_HOST}` }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("refuses a request with no origin and no referer", async () => {
    const response = await GET(configRequest({ origin: null }));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Origin not allowed",
    });
  });

  it("refuses a rate limited reader", async () => {
    blockRateLimit();

    const response = await GET(configRequest());

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({
      error: "Rate limit exceeded. Try again later.",
    });
  });

  it("answers enabled with branding for a project on the free plan", async () => {
    const response = await GET(configRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      enabled: true,
      branding: true,
      narratedRecordingOffered: true,
      narratedRecordingMaxDurationSeconds: 60,
      attachmentsOffered: true,
      conversationOffered: true,
      ...CALLER_ON_A_CLOSED_ORIGIN,
    });
    expect(widgetApiPrisma.subscription.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { referenceId: ORGANIZATION_ID } }),
    );
  });

  // The config is public to the page that embeds the widget: it is read before
  // a Reviewer has a token, so no reviewer token is required.
  it("answers without a reviewer token", async () => {
    const response = await GET(configRequest({ reviewerToken: null }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      enabled: true,
      branding: true,
      narratedRecordingOffered: true,
      narratedRecordingMaxDurationSeconds: 60,
      attachmentsOffered: true,
      conversationOffered: true,
      openOrigin: false,
      reviewer: "unknown",
    });
    expect(widgetApiPrisma.reviewer.findFirst).not.toHaveBeenCalled();
  });

  it("drops the branding for a project on a white label plan", async () => {
    widgetApiPrisma.subscription.findFirst.mockResolvedValue(subscriptionRow());

    const response = await GET(configRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      enabled: true,
      branding: false,
      narratedRecordingOffered: true,
      narratedRecordingMaxDurationSeconds: 180,
      attachmentsOffered: true,
      conversationOffered: true,
      ...CALLER_ON_A_CLOSED_ORIGIN,
    });
  });

  it("reports the widget as disabled when the project turned it off", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(
      projectRow({ widgetConfig: { enabled: false } }),
    );

    const response = await GET(configRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      enabled: false,
      branding: true,
      narratedRecordingOffered: true,
      narratedRecordingMaxDurationSeconds: 60,
      attachmentsOffered: true,
      conversationOffered: true,
      ...CALLER_ON_A_CLOSED_ORIGIN,
    });
  });

  it("defaults to enabled when the project has no widget config row", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(
      projectRow({ widgetConfig: null }),
    );

    const response = await GET(configRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ enabled: true });
  });

  // Self-hosted instances get the full plan without billing, so the branding is
  // off and no subscription is read.
  it("drops the branding off cloud without reading a subscription", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");

    const response = await GET(configRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      enabled: true,
      branding: false,
      narratedRecordingOffered: true,
      narratedRecordingMaxDurationSeconds: 300,
      attachmentsOffered: true,
      conversationOffered: true,
      ...CALLER_ON_A_CLOSED_ORIGIN,
    });
    expect(widgetApiPrisma.subscription.findFirst).not.toHaveBeenCalled();
  });

  // A recent Widget shows the paperclip only when the config announces it, so
  // a server older than Attachments never offers them.
  it("announces Attachments on every Plan and off cloud", async () => {
    widgetApiPrisma.subscription.findFirst.mockResolvedValue(subscriptionRow());
    const paid = await GET(configRequest());
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const selfHosted = await GET(configRequest());

    await expect(paid.json()).resolves.toMatchObject({
      attachmentsOffered: true,
      conversationOffered: true,
    });
    await expect(selfHosted.json()).resolves.toMatchObject({
      attachmentsOffered: true,
      conversationOffered: true,
    });
  });

  // A recent Widget opens the conversation panel only when the config
  // announces it, so it keeps the popover in front of an older server.
  it("announces the conversation on every Plan and off cloud", async () => {
    const free = await GET(configRequest());
    widgetApiPrisma.subscription.findFirst.mockResolvedValue(subscriptionRow());
    const paid = await GET(configRequest());
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const selfHosted = await GET(configRequest());

    for (const response of [free, paid, selfHosted]) {
      await expect(response.json()).resolves.toMatchObject({
        conversationOffered: true,
      });
    }
  });

  describe("narrated Recording", () => {
    // The narrated Recording count queries the Feedbacks with a narrated
    // Recording; the Feedback capacity counts every Feedback.
    function countFeedbacks({
      narrated,
      all,
    }: {
      narrated: number;
      all: number;
    }) {
      widgetApiPrisma.feedback.count.mockImplementation(
        ({ where }: { where: { recordingForm?: string } }) =>
          Promise.resolve(where.recordingForm === "narrated" ? narrated : all),
      );
    }

    async function readNarratedFields() {
      const response = await GET(configRequest());
      expect(response.status).toBe(200);
      const body = (await response.json()) as {
        narratedRecordingOffered: boolean;
        narratedRecordingMaxDurationSeconds: number;
      };
      return {
        offered: body.narratedRecordingOffered,
        maxDurationSeconds: body.narratedRecordingMaxDurationSeconds,
      };
    }

    it.each([
      ["agency", 300],
      ["pro", 180],
    ])("answers the %s Plan's maximum duration", async (plan, seconds) => {
      widgetApiPrisma.subscription.findFirst.mockResolvedValue(
        subscriptionRow({ plan }),
      );

      await expect(readNarratedFields()).resolves.toEqual({
        offered: true,
        maxDurationSeconds: seconds,
      });
    });

    it("offers it on the free Plan under five, with one minute", async () => {
      countFeedbacks({ narrated: 4, all: 10 });

      await expect(readNarratedFields()).resolves.toEqual({
        offered: true,
        maxDurationSeconds: 60,
      });
    });

    it("stops offering it on the free Plan at five narrated Recordings", async () => {
      countFeedbacks({ narrated: 5, all: 5 });

      await expect(readNarratedFields()).resolves.toEqual({
        offered: false,
        maxDurationSeconds: 60,
      });
    });

    it("stops offering it on the free Plan at the Feedback capacity", async () => {
      countFeedbacks({ narrated: 0, all: 20 });

      await expect(readNarratedFields()).resolves.toEqual({
        offered: false,
        maxDurationSeconds: 60,
      });
    });

    it("offers it with five minutes off the cloud, whatever the count", async () => {
      vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
      countFeedbacks({ narrated: 50, all: 500 });

      await expect(readNarratedFields()).resolves.toEqual({
        offered: true,
        maxDurationSeconds: 300,
      });
    });
  });

  it("accepts a localhost origin so the widget can be tested before deploy", async () => {
    const response = await GET(
      configRequest({ origin: "http://localhost:3000" }),
    );

    expect(response.status).toBe(200);
  });
});

describe("GET /api/v1/widget/config: who the caller is on its origin", () => {
  type CallerFields = {
    openOrigin: boolean;
    sharedReview?: boolean;
    reviewer: string;
  };

  async function readCaller(
    overrides: Parameters<typeof configRequest>[0] = {},
  ) {
    const response = await GET(configRequest(overrides));
    expect(response.status).toBe(200);
    const { openOrigin, sharedReview, reviewer } =
      (await response.json()) as CallerFields;
    return { openOrigin, sharedReview, reviewer };
  }

  beforeEach(() => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(
      projectRow({ openOrigins: [OPEN_ORIGIN_HOST] }),
    );
    widgetApiPrisma.subscription.findFirst.mockResolvedValue(subscriptionRow());
  });

  describe("on an Open origin", () => {
    const onOpenOrigin = { origin: OPEN_ORIGIN };

    it("accepts a token somebody handed out, and tells Shared review", async () => {
      await expect(readCaller(onOpenOrigin)).resolves.toEqual({
        openOrigin: true,
        sharedReview: true,
        reviewer: "accepted",
      });
    });

    it("accepts a browser-held token", async () => {
      widgetApiPrisma.reviewer.findFirst.mockResolvedValue(
        browserHeldReviewerRow(),
      );

      await expect(readCaller(onOpenOrigin)).resolves.toMatchObject({
        reviewer: "accepted",
      });
    });

    it("says deactivated for a deactivated Reviewer", async () => {
      widgetApiPrisma.reviewer.findFirst.mockResolvedValue(
        browserHeldReviewerRow({ isActive: false }),
      );

      await expect(readCaller(onOpenOrigin)).resolves.toMatchObject({
        reviewer: "deactivated",
      });
    });

    it("says unknown for a token nobody holds in the Project", async () => {
      widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);

      await expect(readCaller(onOpenOrigin)).resolves.toMatchObject({
        openOrigin: true,
        reviewer: "unknown",
      });
    });

    it("tells Shared review off", async () => {
      widgetApiPrisma.project.findFirst.mockResolvedValue(
        projectRow({ openOrigins: [OPEN_ORIGIN_HOST], sharedReview: false }),
      );

      await expect(readCaller(onOpenOrigin)).resolves.toMatchObject({
        sharedReview: false,
      });
    });
  });

  describe("on another Allowed origin", () => {
    it("accepts a token somebody handed out, and tells no Shared review", async () => {
      await expect(readCaller()).resolves.toEqual({
        openOrigin: false,
        sharedReview: undefined,
        reviewer: "accepted",
      });
    });

    it("says unknown for a browser-held token", async () => {
      widgetApiPrisma.reviewer.findFirst.mockResolvedValue(
        browserHeldReviewerRow(),
      );

      await expect(readCaller()).resolves.toMatchObject({
        reviewer: "unknown",
      });
    });

    it("says deactivated for a deactivated Reviewer", async () => {
      widgetApiPrisma.reviewer.findFirst.mockResolvedValue(
        reviewerRow({ isActive: false }),
      );

      await expect(readCaller()).resolves.toMatchObject({
        reviewer: "deactivated",
      });
    });

    it("says unknown for a token nobody holds in the Project", async () => {
      widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);

      await expect(readCaller()).resolves.toMatchObject({
        reviewer: "unknown",
      });
    });
  });

  describe("on an origin that closed", () => {
    it("says unknown for the browser-held token of a Reviewer born there", async () => {
      widgetApiPrisma.project.findFirst.mockResolvedValue(projectRow());
      widgetApiPrisma.reviewer.findFirst.mockResolvedValue(
        browserHeldReviewerRow(),
      );

      await expect(readCaller({ origin: OPEN_ORIGIN })).resolves.toEqual({
        openOrigin: false,
        sharedReview: undefined,
        reviewer: "unknown",
      });
    });

    it("says closed once the Plan moves to Free", async () => {
      widgetApiPrisma.subscription.findFirst.mockResolvedValue(null);
      widgetApiPrisma.reviewer.findFirst.mockResolvedValue(
        browserHeldReviewerRow(),
      );

      await expect(readCaller({ origin: OPEN_ORIGIN })).resolves.toMatchObject({
        openOrigin: false,
        reviewer: "unknown",
      });
    });
  });
});

describe("GET /api/v1/widget/config: the counter it charges", () => {
  const OPEN_READS = rateLimitKey(PROJECT_ID, "open:read");
  const READS = rateLimitKey(PROJECT_ID, "read");

  beforeEach(() => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(
      projectRow({ openOrigins: [OPEN_ORIGIN_HOST] }),
    );
    widgetApiPrisma.subscription.findFirst.mockResolvedValue(subscriptionRow());
  });

  it.each([
    ["a browser-held token", () => browserHeldReviewerRow()],
    ["an unknown token", () => null],
    ["a deactivated Reviewer", () => reviewerRow({ isActive: false })],
  ])("charges %s on an Open origin to the open reads", async (_case, row) => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(row());

    const response = await GET(configRequest({ origin: OPEN_ORIGIN }));

    expect(response.status).toBe(200);
    expect(rateLimitTable.get(OPEN_READS)?.count).toBe(1);
    expect(rateLimitTable.has(READS)).toBe(false);
  });

  it("charges a token somebody handed out to `read`, on an Open origin too", async () => {
    fillRateLimit(OPEN_READS, 1000);

    const response = await GET(configRequest({ origin: OPEN_ORIGIN }));

    expect(response.status).toBe(200);
    expect(rateLimitTable.get(READS)?.count).toBe(1);
  });

  it("charges any caller off an Open origin to `read`, as today", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(null);

    const response = await GET(configRequest());

    expect(response.status).toBe(200);
    expect(rateLimitTable.get(READS)?.count).toBe(1);
    expect(rateLimitTable.has(OPEN_READS)).toBe(false);
  });

  it("refuses a browser-held token past the open reads", async () => {
    widgetApiPrisma.reviewer.findFirst.mockResolvedValue(
      browserHeldReviewerRow(),
    );
    fillRateLimit(OPEN_READS, 1000);

    const response = await GET(configRequest({ origin: OPEN_ORIGIN }));

    expect(response.status).toBe(429);
  });
});

describe("GET /api/v1/widget/config once the end of v1 is dated", () => {
  it("carries no Deprecation, Sunset or Link header", async () => {
    const response = await GET(configRequest());

    expect(response.status).toBe(200);
    expect(response.headers.get("deprecation")).toBeNull();
    expect(response.headers.get("sunset")).toBeNull();
    expect(response.headers.get("link")).toBeNull();
  });
});

describe("GET /api/v1/widget/config once v1 is turned off", () => {
  it("answers as before with API_V1_ENABLED=false", async () => {
    vi.stubEnv("API_V1_ENABLED", "false");

    const response = await GET(configRequest());

    expect(response.status).toBe(200);
    expect(response.headers.get("deprecation")).toBeNull();
  });
});
