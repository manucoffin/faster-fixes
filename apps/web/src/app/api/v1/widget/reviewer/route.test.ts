/**
 * Contract tests of `POST /api/v1/widget/reviewer`, what a browser on an Open
 * origin sends to become a Reviewer. They assert on the answer and on the
 * rows the database double holds, never on how the handler reaches them.
 */

import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ALLOWED_ORIGIN,
  EXTRA_ORIGIN,
  OPEN_ORIGIN,
  OPEN_ORIGIN_HOST,
  PROJECT_ID,
  fillRateLimit,
  projectRow,
  rateLimitTable,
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

const { POST } = await import("./route");
const { rateLimitKey } = await import("@/server/rate-limit/check-rate-limit");

const ROUTE_URL = "https://app.test/api/v1/widget/reviewer";
const SECRET = "ab".repeat(24);
const OTHER_SECRET = "cd".repeat(24);
const HOUR = 3_600_000;

/** The `n`th secret of a run of visitors, each well formed and distinct. */
function nthSecret(n: number) {
  return n.toString(16).padStart(48, "0");
}

const PROJECT_CREATIONS = rateLimitKey(PROJECT_ID, "open:create");

/** The keys of the counters per address of the Reviewer creation. */
function addressCreationKeys() {
  const prefix = rateLimitKey("", "open:create:address");
  return [...rateLimitTable.keys()].filter((key) => key.startsWith(prefix));
}

type ReviewerRow = {
  id: string;
  projectId: string;
  name: string;
  token: string;
  createdVia: string;
  tokenEncrypted: string | null;
  isActive: boolean;
};

/** The Reviewer rows the database double holds. */
const reviewers: ReviewerRow[] = [];

function sha256Hex(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function storeReviewer(overrides: Partial<ReviewerRow> = {}) {
  const row: ReviewerRow = {
    id: `reviewer_${reviewers.length + 1}`,
    projectId: PROJECT_ID,
    name: "Marie",
    token: sha256Hex(SECRET),
    createdVia: "open_origin",
    tokenEncrypted: null,
    isActive: true,
    ...overrides,
  };
  reviewers.push(row);
  return row;
}

function createRequest({
  name = "Marie" as unknown,
  secret = SECRET as string | null,
  origin = OPEN_ORIGIN as string | null,
  apiKey,
  address = "203.0.113.7" as string | null,
}: {
  name?: unknown;
  secret?: string | null;
  origin?: string | null;
  apiKey?: string | null;
  /** Sent as `X-Forwarded-For`; `null` sends no address. */
  address?: string | null;
} = {}) {
  return widgetRequest(ROUTE_URL, {
    method: "POST",
    origin,
    apiKey,
    reviewerToken: secret,
    headers: {
      "content-type": "application/json",
      ...(address ? { "x-forwarded-for": address } : {}),
    },
    body: JSON.stringify({ name }),
  });
}

beforeEach(() => {
  resetWidgetApiDoubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  reviewers.length = 0;

  widgetApiPrisma.project.findFirst.mockResolvedValue(
    projectRow({ openOrigins: [OPEN_ORIGIN_HOST] }),
  );
  widgetApiPrisma.subscription.findFirst.mockResolvedValue(subscriptionRow());
  widgetApiPrisma.reviewer.findFirst.mockImplementation(
    ({ where }: { where: { token: { in: string[] }; projectId: string } }) =>
      Promise.resolve(
        reviewers.find(
          (row) =>
            row.projectId === where.projectId &&
            where.token.in.includes(row.token),
        ) ?? null,
      ),
  );
  widgetApiPrisma.reviewer.create.mockImplementation(
    ({ data }: { data: Omit<ReviewerRow, "id" | "isActive"> }) => {
      if (reviewers.some((row) => row.token === data.token)) {
        return Promise.reject(
          Object.assign(new Error("Unique constraint"), { code: "P2002" }),
        );
      }
      const row = storeReviewer(data);
      return Promise.resolve({ id: row.id, name: row.name });
    },
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/v1/widget/reviewer", () => {
  describe("on an Open origin", () => {
    it("creates a Reviewer from the secret and the name", async () => {
      const response = await POST(createRequest());

      expect(response.status).toBe(201);
      const body = await response.json();
      expect(body).toEqual({ reviewer: { id: "reviewer_1", name: "Marie" } });
      expect(reviewers).toEqual([
        expect.objectContaining({
          projectId: PROJECT_ID,
          name: "Marie",
          createdVia: "open_origin",
        }),
      ]);
    });

    it("stores the hash of the secret only, never a copy that can be rebuilt", async () => {
      await POST(createRequest());

      const [row] = reviewers;
      expect(row?.token).toBe(sha256Hex(SECRET));
      expect(row?.tokenEncrypted).toBeNull();
      expect(JSON.stringify(reviewers)).not.toContain(SECRET);
    });

    it("trims the name and collapses its inner spaces", async () => {
      const response = await POST(createRequest({ name: "  Marie   Curie " }));

      await expect(response.json()).resolves.toMatchObject({
        reviewer: { name: "Marie Curie" },
      });
    });

    it("answers the same secret again with the same Reviewer, unchanged", async () => {
      await POST(createRequest());

      const response = await POST(createRequest({ name: "Somebody else" }));

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        reviewer: { id: "reviewer_1", name: "Marie" },
      });
      expect(reviewers).toHaveLength(1);
    });

    it("creates one Reviewer for two requests at once", async () => {
      const responses = await Promise.all([
        POST(createRequest()),
        POST(createRequest()),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 201,
      ]);
      expect(reviewers).toHaveLength(1);
    });

    it("makes two Reviewers of two visitors with the same name", async () => {
      await POST(createRequest());
      const response = await POST(createRequest({ secret: OTHER_SECRET }));

      expect(response.status).toBe(201);
      expect(reviewers.map((row) => row.name)).toEqual(["Marie", "Marie"]);
      expect(new Set(reviewers.map((row) => row.id)).size).toBe(2);
    });

    it("opens a pattern's hosts and ignores a leading www.", async () => {
      widgetApiPrisma.project.findFirst.mockResolvedValue(
        projectRow({ openOrigins: ["*.client.test"] }),
      );

      const response = await POST(
        createRequest({ origin: "https://www.pr-12.client.test" }),
      );

      expect(response.status).toBe(201);
    });

    it("is open on a self-hosted instance, which has no Plan", async () => {
      vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
      widgetApiPrisma.subscription.findFirst.mockResolvedValue(null);

      const response = await POST(createRequest());

      expect(response.status).toBe(201);
    });
  });

  describe("refusals, in order", () => {
    it("refuses an unknown Project with 401", async () => {
      widgetApiPrisma.project.findFirst.mockResolvedValue(null);

      const response = await POST(createRequest({ secret: "bad", name: "" }));

      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    });

    it("refuses an origin outside the Allowed origins with 403", async () => {
      const response = await POST(
        createRequest({ origin: "https://evil.test", secret: "bad" }),
      );

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({
        error: "Origin not allowed",
      });
    });

    it.each([
      ["an Allowed origin no Open origin matches", { origin: ALLOWED_ORIGIN }],
      ["an Extra origin that is not open", { origin: EXTRA_ORIGIN }],
      [
        "a subdomain of an Open origin, never implied",
        { origin: `https://app.${OPEN_ORIGIN_HOST}` },
      ],
      ["localhost, never open", { origin: "http://localhost:3000" }],
    ])("refuses %s with 403", async (_case, init) => {
      const response = await POST(createRequest({ ...init, secret: "bad" }));

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({
        error: "Origin not open",
      });
      expect(reviewers).toHaveLength(0);
    });

    it("refuses an Open origin while the Widget is disabled", async () => {
      widgetApiPrisma.project.findFirst.mockResolvedValue(
        projectRow({
          openOrigins: [OPEN_ORIGIN_HOST],
          widgetConfig: { enabled: false },
        }),
      );

      const response = await POST(createRequest());

      expect(response.status).toBe(403);
    });

    it("refuses an Open origin on Free, its list suspended", async () => {
      widgetApiPrisma.subscription.findFirst.mockResolvedValue(null);

      const response = await POST(createRequest());

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({
        error: "Origin not open",
      });
    });

    it("refuses an Open origin outside the Allowed origins", async () => {
      widgetApiPrisma.project.findFirst.mockResolvedValue(
        projectRow({
          extraOrigins: [],
          openOrigins: ["client-preview.vercel.app"],
        }),
      );

      const response = await POST(createRequest({ origin: EXTRA_ORIGIN }));

      expect(response.status).toBe(403);
    });

    it("refuses the secret of a deactivated Reviewer with 403, before its name", async () => {
      storeReviewer({ isActive: false });

      const response = await POST(createRequest({ name: "" }));

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({
        error: "Invalid reviewer token",
      });
    });

    it.each([
      ["no secret", null],
      ["a secret too short", "ab".repeat(23)],
      ["a secret outside hexadecimal", "zz".repeat(24)],
    ])("refuses %s with 400, before the name", async (_case, secret) => {
      const response = await POST(createRequest({ secret, name: "" }));

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        error: "Invalid reviewer token",
      });
      expect(reviewers).toHaveLength(0);
    });

    it.each([
      ["an empty name", ""],
      ["a name of spaces only", "    "],
      ["a name past 50 characters", "M".repeat(51)],
      ["a name that is not a string", 42],
    ])("refuses %s with 422", async (_case, name) => {
      const response = await POST(createRequest({ name }));

      expect(response.status).toBe(422);
      await expect(response.json()).resolves.toEqual({
        error: "Enter a name of 1 to 50 characters.",
      });
      expect(reviewers).toHaveLength(0);
    });

    it("refuses a secret that is another Project's token with 400", async () => {
      storeReviewer({ projectId: "project_2" });

      const response = await POST(createRequest());

      expect(response.status).toBe(400);
      expect(reviewers).toHaveLength(1);
    });
  });
  describe("limits", () => {
    async function createMany(count: number, address: string | null) {
      const statuses: number[] = [];
      for (let n = 0; n < count; n += 1) {
        const response = await POST(
          createRequest({ secret: nthSecret(n + 1), address }),
        );
        statuses.push(response.status);
      }
      return statuses;
    }

    it("refuses an 11th creation from one address in the hour with 429", async () => {
      const statuses = await createMany(11, "203.0.113.7");

      expect(statuses.slice(0, 10)).toEqual(Array(10).fill(201));
      expect(statuses[10]).toBe(429);
      expect(reviewers).toHaveLength(10);
    });

    it("answers the refusal in the published shape", async () => {
      await createMany(10, "203.0.113.7");

      const response = await POST(
        createRequest({ secret: OTHER_SECRET, address: "203.0.113.7" }),
      );

      expect(response.status).toBe(429);
      await expect(response.json()).resolves.toEqual({
        error: "Rate limit exceeded. Try again later.",
      });
    });

    it("lets another address create once one is past its limit", async () => {
      await createMany(11, "203.0.113.7");

      const response = await POST(
        createRequest({ secret: OTHER_SECRET, address: "198.51.100.4" }),
      );

      expect(response.status).toBe(201);
    });

    it("leaves the Project's budget alone when the address refuses", async () => {
      await createMany(15, "203.0.113.7");

      expect(rateLimitTable.get(PROJECT_CREATIONS)?.count).toBe(10);
    });

    it("refuses past 100 creations in the Project, whatever the address", async () => {
      fillRateLimit(PROJECT_CREATIONS, 100);

      const response = await POST(createRequest({ address: "198.51.100.4" }));

      expect(response.status).toBe(429);
      expect(reviewers).toHaveLength(0);
    });

    it("opens again once the window is over", async () => {
      await createMany(11, "203.0.113.7");
      fillRateLimit(PROJECT_CREATIONS, 100, HOUR + 1);
      for (const key of addressCreationKeys()) fillRateLimit(key, 11, HOUR + 1);

      const response = await POST(
        createRequest({ secret: OTHER_SECRET, address: "203.0.113.7" }),
      );

      expect(response.status).toBe(201);
    });

    it("does not count a secret already known", async () => {
      await POST(createRequest());
      fillRateLimit(PROJECT_CREATIONS, 100);

      const response = await POST(createRequest());

      expect(response.status).toBe(200);
      expect(rateLimitTable.get(PROJECT_CREATIONS)?.count).toBe(100);
    });

    it("counts no refused secret or name", async () => {
      await POST(createRequest({ secret: "not-a-secret" }));
      await POST(createRequest({ name: "" }));

      expect(rateLimitTable.size).toBe(0);
    });

    it("skips the limit per address without one, and keeps the Project's", async () => {
      const statuses = await createMany(12, null);

      expect(statuses).toEqual(Array(12).fill(201));
      expect(addressCreationKeys()).toEqual([]);

      fillRateLimit(PROJECT_CREATIONS, 100);
      const response = await POST(
        createRequest({ secret: OTHER_SECRET, address: null }),
      );
      expect(response.status).toBe(429);
    });

    it("counts two addresses of one IPv6 /64 as one", async () => {
      for (let n = 0; n < 10; n += 1) {
        await POST(
          createRequest({
            secret: nthSecret(n + 1),
            address: `2001:db8:abcd:12::${n + 1}`,
          }),
        );
      }

      const response = await POST(
        createRequest({
          secret: OTHER_SECRET,
          address: "2001:db8:abcd:12:ffff::1",
        }),
      );

      expect(response.status).toBe(429);
      expect(addressCreationKeys()).toHaveLength(1);
    });

    it("stores no address in clear", async () => {
      await POST(createRequest({ address: "203.0.113.7" }));
      await POST(
        createRequest({ secret: OTHER_SECRET, address: "2001:db8:abcd:12::1" }),
      );

      const keys = [...rateLimitTable.keys()].join("\n");
      expect(keys).not.toContain("203.0.113.7");
      expect(keys).not.toContain("2001:db8");
      expect(keys).not.toContain("reviewer_");
    });
  });
});
