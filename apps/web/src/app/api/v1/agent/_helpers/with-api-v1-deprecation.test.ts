/**
 * The wrapper of the five v1 operations, driven through their real handlers:
 * the deprecation headers, and `API_V1_ENABLED`, off, answering `410` before
 * the token is looked at.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  agentApiPrisma,
  agentRequest,
  API_V1_DEPRECATION,
  API_V1_DEPRECATION_HEADERS,
  deprecationHeadersOf,
  getApiV1DeprecationDouble,
  PROJECT_PUBLIC_ID,
  resetAgentApiDoubles,
} from "./agent-api-test-doubles";
import { getApiV1RemovalDate } from "@/app/_constants/api-v1-deprecation";
import { getApiV1DeprecationHeaders } from "./with-api-v1-deprecation";

vi.mock("@/app/_constants/api-v1-deprecation", async (importOriginal) => {
  const { getApiV1DeprecationDouble } =
    await import("./agent-api-test-doubles");
  return {
    ...(await importOriginal<Record<string, unknown>>()),
    getApiV1Deprecation: getApiV1DeprecationDouble,
  };
});

vi.mock("@workspace/db", async () => {
  const { agentApiPrisma } = await import("./agent-api-test-doubles");
  return { prisma: agentApiPrisma };
});

vi.mock("@/server/storage/get-signed-asset-url", async () => {
  const { getSignedAssetUrlDouble } = await import("./agent-api-test-doubles");
  return { getSignedAssetUrl: getSignedAssetUrlDouble };
});

vi.mock("@/server/inngest", async () => {
  const { inngestSendDouble } = await import("./agent-api-test-doubles");
  return { inngest: { send: inngestSendDouble } };
});

vi.mock("@/server/storage/objects", () => ({ getStorageObject: vi.fn() }));

const feedbacksRoute = await import("../feedbacks/route");
const feedbackRoute = await import("../feedbacks/[id]/route");
const statusRoute = await import("../feedbacks/[id]/status/route");
const videosRoute = await import("../videos/route");

const ORIGIN = "https://app.test/api/v1/agent";
const idParams = { params: Promise.resolve({ id: "feedback_1" }) };

type Operation = {
  name: string;
  call: (token: string | null) => Promise<Response>;
};

const operations: Operation[] = [
  {
    name: "GET /feedbacks",
    call: (token) =>
      feedbacksRoute.GET(
        agentRequest(`${ORIGIN}/feedbacks?project=${PROJECT_PUBLIC_ID}`, {
          token,
        }),
      ),
  },
  {
    name: "POST /feedbacks",
    call: (token) =>
      feedbacksRoute.POST(
        agentRequest(`${ORIGIN}/feedbacks`, {
          method: "POST",
          token,
          body: { project: PROJECT_PUBLIC_ID, feedbacks: [] },
        }),
      ),
  },
  {
    name: "GET /feedbacks/[id]",
    call: (token) =>
      feedbackRoute.GET(
        agentRequest(`${ORIGIN}/feedbacks/feedback_1`, { token }),
        idParams,
      ),
  },
  {
    name: "POST /feedbacks/[id]/status",
    call: (token) =>
      statusRoute.POST(
        agentRequest(`${ORIGIN}/feedbacks/feedback_1/status`, {
          method: "POST",
          token,
          body: { status: "resolved" },
        }),
        idParams,
      ),
  },
  {
    name: "GET /videos",
    call: (token) =>
      videosRoute.GET(
        agentRequest(`${ORIGIN}/videos?project=${PROJECT_PUBLIC_ID}`, {
          token,
        }),
      ),
  },
];

const GONE_BODY = {
  error:
    "REST API v1 ended on January 12, 2028. Upgrade to @fasterfixes/mcp 1.x, or call /api/v2 instead. The migration guide is at https://www.faster-fixes.com/docs/api-reference/migrate-from-v1.",
  code: "GONE",
};

beforeEach(() => {
  resetAgentApiDoubles();
  getApiV1DeprecationDouble.mockReturnValue(API_V1_DEPRECATION);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("v1 turned off with API_V1_ENABLED=false", () => {
  beforeEach(() => {
    vi.stubEnv("API_V1_ENABLED", "false");
  });

  it.each(operations)(
    "$name answers 410 GONE with the three deprecation headers",
    async ({ call }) => {
      const response = await call("ff_agent_characterization");

      expect(response.status).toBe(410);
      await expect(response.json()).resolves.toEqual(GONE_BODY);
      expect(deprecationHeadersOf(response)).toEqual(
        API_V1_DEPRECATION_HEADERS,
      );
    },
  );

  it.each(operations)(
    "$name answers 410 without a token, before looking at one",
    async ({ call }) => {
      const response = await call(null);

      expect(response.status).toBe(410);
      await expect(response.json()).resolves.toEqual(GONE_BODY);
      expect(agentApiPrisma.agentToken.findFirst).not.toHaveBeenCalled();
    },
  );

  it("says that v1 has ended, without a date, while the dates are unset", async () => {
    getApiV1DeprecationDouble.mockReturnValue(null);

    const response = await operations[0]!.call(null);

    expect(response.status).toBe(410);
    await expect(response.json()).resolves.toEqual({
      error:
        "REST API v1 has ended. Upgrade to @fasterfixes/mcp 1.x, or call /api/v2 instead. The migration guide is at https://www.faster-fixes.com/docs/api-reference/migrate-from-v1.",
      code: "GONE",
    });
    expect(deprecationHeadersOf(response)).toEqual({
      deprecation: null,
      sunset: null,
      link: null,
    });
  });
});

describe.each([
  ["unset", undefined],
  ["true", "true"],
])("v1 with API_V1_ENABLED %s", (_label, value) => {
  beforeEach(() => {
    vi.stubEnv("API_V1_ENABLED", value);
  });

  it.each(operations)(
    "$name answers as before: 401 without a token",
    async ({ call }) => {
      const response = await call(null);

      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toEqual({
        error: "Unauthorized",
        code: "UNAUTHORIZED",
      });
    },
  );
});

describe("getApiV1DeprecationHeaders", () => {
  it("writes the deprecation date as an RFC 9745 structured-field Date", () => {
    const headers = getApiV1DeprecationHeaders({
      deprecatedAt: new Date("2027-01-12T00:00:00.000Z"),
      sunsetAt: new Date("2028-01-12T00:00:00.000Z"),
    });

    expect(headers.Deprecation).toBe("@1799712000");
  });

  it("drops the milliseconds of the deprecation date rather than rounding up", () => {
    const headers = getApiV1DeprecationHeaders({
      deprecatedAt: new Date("2027-01-12T00:00:00.999Z"),
      sunsetAt: new Date("2028-01-12T00:00:00.000Z"),
    });

    expect(headers.Deprecation).toBe("@1799712000");
  });

  it("writes Sunset as an RFC 8594 HTTP-date and links to the migration guide", () => {
    const headers = getApiV1DeprecationHeaders({
      deprecatedAt: new Date("2027-01-12T00:00:00.000Z"),
      sunsetAt: new Date("2028-01-12T00:00:00.000Z"),
    });

    expect(headers).toEqual({
      Deprecation: "@1799712000",
      Sunset: "Wed, 12 Jan 2028 00:00:00 GMT",
      Link: '<https://www.faster-fixes.com/docs/api-reference/migrate-from-v1>; rel="deprecation"; type="text/html"',
    });
  });
});

describe("getApiV1RemovalDate", () => {
  it("falls six months after Sunset, the second date of the self-hosting page", () => {
    expect(getApiV1RemovalDate(API_V1_DEPRECATION).toISOString()).toBe(
      "2028-07-12T00:00:00.000Z",
    );
  });
});
