/**
 * Contract tests of `GET /api/v1/widget/visitor`, what the Widget asks on
 * every page load when the browser holds no Reviewer token. They assert on the
 * answer, its caching headers and the counters, never on how the handler
 * reaches them.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ALLOWED_ORIGIN,
  OPEN_ORIGIN,
  OPEN_ORIGIN_HOST,
  PROJECT_PUBLIC_ID,
  projectRow,
  resetWidgetApiDoubles,
  subscriptionRow,
  widgetApiPrisma,
  widgetRequest,
} from "../../feedback/_helpers/widget-api-test-doubles";

vi.mock("@workspace/db", async () => {
  const { widgetApiPrisma } =
    await import("../../feedback/_helpers/widget-api-test-doubles");
  return { prisma: widgetApiPrisma };
});

const { GET } = await import("./route");

const ROUTE_URL = "https://app.test/api/v1/widget/visitor";

/**
 * The request a visitor's browser sends: the Project in the query, its page's
 * `Origin`, and no custom header, so no preflight.
 */
function visitorRequest({
  project = PROJECT_PUBLIC_ID as string | null,
  origin = OPEN_ORIGIN as string | null,
} = {}) {
  const url = project
    ? `${ROUTE_URL}?project=${encodeURIComponent(project)}`
    : ROUTE_URL;
  return widgetRequest(url, { origin, apiKey: null, reviewerToken: null });
}

const CLOSED = { open: false };

beforeEach(() => {
  resetWidgetApiDoubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  widgetApiPrisma.project.findFirst.mockResolvedValue(
    projectRow({ openOrigins: [OPEN_ORIGIN_HOST] }),
  );
  widgetApiPrisma.subscription.findFirst.mockResolvedValue(subscriptionRow());
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/v1/widget/visitor", () => {
  it("answers open with the Widget config on an Open origin", async () => {
    const response = await GET(visitorRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      open: true,
      config: {
        enabled: true,
        branding: false,
        narratedRecordingOffered: true,
        narratedRecordingMaxDurationSeconds: 180,
        attachmentsOffered: true,
        conversationOffered: true,
        openOrigin: true,
        sharedReview: true,
        reviewer: "unknown",
      },
    });
  });

  it("tells Shared review off, so the Widget requests no list", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(
      projectRow({ openOrigins: [OPEN_ORIGIN_HOST], sharedReview: false }),
    );

    const response = await GET(visitorRequest());

    await expect(response.json()).resolves.toMatchObject({
      open: true,
      config: { sharedReview: false },
    });
  });

  it("answers open on a self-hosted instance, which has no Plan", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");

    const response = await GET(visitorRequest());

    await expect(response.json()).resolves.toMatchObject({ open: true });
  });

  describe("gives the same closed answer", () => {
    it.each([
      [
        "for an unknown Project",
        () => widgetApiPrisma.project.findFirst.mockResolvedValue(null),
        {},
      ],
      ["with no Project in the query", () => {}, { project: null }],
      ["for a foreign origin", () => {}, { origin: "https://evil.test" }],
      ["with no origin", () => {}, { origin: null }],
      [
        "for an Allowed origin that is not open",
        () => {},
        { origin: ALLOWED_ORIGIN },
      ],
      [
        "for a Project with nothing open",
        () => widgetApiPrisma.project.findFirst.mockResolvedValue(projectRow()),
        {},
      ],
      [
        "for an Open origin outside the Allowed origins",
        () =>
          widgetApiPrisma.project.findFirst.mockResolvedValue(
            projectRow({ openOrigins: ["preview.elsewhere.test"] }),
          ),
        { origin: "https://preview.elsewhere.test" },
      ],
      [
        "for a list suspended on Free",
        () => widgetApiPrisma.subscription.findFirst.mockResolvedValue(null),
        {},
      ],
      [
        "for a disabled Widget",
        () =>
          widgetApiPrisma.project.findFirst.mockResolvedValue(
            projectRow({
              openOrigins: [OPEN_ORIGIN_HOST],
              widgetConfig: { enabled: false },
            }),
          ),
        {},
      ],
    ])("%s", async (_case, arrange, request) => {
      arrange();

      const response = await GET(visitorRequest(request));

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual(CLOSED);
    });
  });

  it("lets the browser keep a closed answer five minutes", async () => {
    const response = await GET(visitorRequest({ origin: ALLOWED_ORIGIN }));

    expect(response.headers.get("cache-control")).toBe("private, max-age=300");
    expect(response.headers.get("vary")).toBe("Origin");
  });

  it("never lets an open answer be kept", async () => {
    const response = await GET(visitorRequest());

    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("vary")).toBe("Origin");
  });

  it("charges no counter, open or closed", async () => {
    await GET(visitorRequest());
    await GET(visitorRequest({ origin: ALLOWED_ORIGIN }));

    expect(widgetApiPrisma.$queryRaw).not.toHaveBeenCalled();
  });

  it("stops after reading the Project when nothing is open", async () => {
    widgetApiPrisma.project.findFirst.mockResolvedValue(projectRow());

    await GET(visitorRequest());

    expect(widgetApiPrisma.project.findFirst).toHaveBeenCalledTimes(1);
    expect(widgetApiPrisma.subscription.findFirst).not.toHaveBeenCalled();
    expect(widgetApiPrisma.reviewer.findFirst).not.toHaveBeenCalled();
    expect(widgetApiPrisma.feedback.count).not.toHaveBeenCalled();
  });
});
