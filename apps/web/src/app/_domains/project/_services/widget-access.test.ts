/**
 * What the browser holds, on an Open origin and on another Allowed origin, as
 * the shared check of every Widget route that takes a Reviewer token answers
 * it. The database is the one double: the Project, Plan and Reviewer reads run
 * for real on top of it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  project: { findFirst: vi.fn() },
  reviewer: { findFirst: vi.fn() },
  subscription: { findFirst: vi.fn() },
  $queryRaw: vi.fn(),
}));

vi.mock("@workspace/db", () => ({ prisma: db }));

const { requireWidgetOpenOrigin, requireWidgetReviewer } =
  await import("./widget-access");

const OPEN_ORIGIN = "https://staging.client.test";
const OTHER_ALLOWED_ORIGIN = "https://client.test";

function project(overrides: Record<string, unknown> = {}) {
  return {
    id: "project_1",
    publicId: "proj_public_1",
    organizationId: "organization_1",
    domain: "client.test",
    extraOrigins: ["client-*.vercel.app"],
    openOrigins: ["staging.client.test", "client-git-*.vercel.app"],
    widgetConfig: null,
    ...overrides,
  };
}

const PERIOD_START = new Date(Date.now() - 60 * 60 * 1000);

const proSubscription = {
  id: "subscription_1",
  referenceId: "organization_1",
  plan: "pro",
  status: "active",
  createdAt: PERIOD_START,
  periodStart: PERIOD_START,
  periodEnd: null,
};

const handedOut = {
  id: "reviewer_1",
  name: "Dana",
  isActive: true,
  createdVia: "member",
  tokenEncrypted: "encrypted",
};

const browserHeld = {
  id: "reviewer_2",
  name: "Marie",
  isActive: true,
  createdVia: "open_origin",
  tokenEncrypted: null,
};

// After "New link": the token is one a Member handed out.
const givenNewLink = { ...browserHeld, tokenEncrypted: "encrypted" };

function headers(origin: string, token: string | null = "token") {
  const result = new Headers({ "x-api-key": "proj_public_1", origin });
  if (token) result.set("x-reviewer-token", token);
  return result;
}

async function accepts(origin: string) {
  const access = await requireWidgetReviewer(headers(origin), "read");
  return access.ok;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  db.project.findFirst.mockResolvedValue(project());
  db.subscription.findFirst.mockResolvedValue(proSubscription);
  db.$queryRaw.mockResolvedValue([
    { count: 1, lastRequest: BigInt(Date.now()) },
  ]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("requireWidgetReviewer", () => {
  it.each([
    ["an active token somebody handed out", handedOut, true, true],
    ["an active browser-held token", browserHeld, true, false],
    ["a browser-held token given a New link", givenNewLink, true, true],
    [
      "the token of a deactivated Reviewer",
      { ...handedOut, isActive: false },
      false,
      false,
    ],
    ["an unknown token", null, false, false],
  ])(
    "with %s: accepted on an Open origin %s, elsewhere %s",
    async (_case, reviewer, onOpenOrigin, elsewhere) => {
      db.reviewer.findFirst.mockResolvedValue(reviewer);

      await expect(accepts(OPEN_ORIGIN)).resolves.toBe(onOpenOrigin);
      await expect(accepts(OTHER_ALLOWED_ORIGIN)).resolves.toBe(elsewhere);
    },
  );

  it("refuses a browser-held token with the published 403 refusal", async () => {
    db.reviewer.findFirst.mockResolvedValue(browserHeld);

    await expect(
      requireWidgetReviewer(headers(OTHER_ALLOWED_ORIGIN), "read"),
    ).resolves.toEqual({ ok: false, refusal: "invalid_reviewer_token" });
  });

  it("reads no Plan for a token somebody handed out", async () => {
    db.reviewer.findFirst.mockResolvedValue(handedOut);

    await accepts(OPEN_ORIGIN);

    expect(db.subscription.findFirst).not.toHaveBeenCalled();
  });

  describe("closing the origin refuses a browser-held token at the next request", () => {
    beforeEach(() => {
      db.reviewer.findFirst.mockResolvedValue(browserHeld);
    });

    it.each([
      ["removing the Open origin", { openOrigins: [] }],
      [
        "removing the Extra origin that covered it",
        { extraOrigins: [], openOrigins: ["client-git-*.vercel.app"] },
      ],
      ["disabling the Widget", { widgetConfig: { enabled: false } }],
    ])(
      "%s, and undoing it accepts the same Reviewer",
      async (_case, closed) => {
        const origin = "https://client-git-fix.vercel.app";
        db.project.findFirst.mockResolvedValue(project(closed));
        await expect(accepts(origin)).resolves.toBe(false);

        db.project.findFirst.mockResolvedValue(project());
        const access = await requireWidgetReviewer(headers(origin), "read");
        expect(access).toMatchObject({
          ok: true,
          reviewer: { id: "reviewer_2" },
        });
      },
    );

    it("moving to Free, and coming back accepts the same Reviewer", async () => {
      db.subscription.findFirst.mockResolvedValue(null);
      await expect(accepts(OPEN_ORIGIN)).resolves.toBe(false);

      db.subscription.findFirst.mockResolvedValue(proSubscription);
      await expect(accepts(OPEN_ORIGIN)).resolves.toBe(true);
    });
  });

  it("accepts a browser-held token on a self-hosted instance, which has no Plan", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    db.subscription.findFirst.mockResolvedValue(null);
    db.reviewer.findFirst.mockResolvedValue(browserHeld);

    await expect(accepts(OPEN_ORIGIN)).resolves.toBe(true);
  });
});

describe("requireWidgetOpenOrigin", () => {
  it("passes on an Open origin", async () => {
    await expect(
      requireWidgetOpenOrigin(headers(OPEN_ORIGIN, null)),
    ).resolves.toMatchObject({ ok: true, project: { id: "project_1" } });
  });

  it("refuses an Allowed origin no Open origin matches", async () => {
    await expect(
      requireWidgetOpenOrigin(headers(OTHER_ALLOWED_ORIGIN, null)),
    ).resolves.toEqual({ ok: false, refusal: "origin_not_open" });
  });

  it("stops after reading the Project when nothing is open", async () => {
    db.project.findFirst.mockResolvedValue(project({ openOrigins: [] }));

    await requireWidgetOpenOrigin(headers(OPEN_ORIGIN, null));

    expect(db.subscription.findFirst).not.toHaveBeenCalled();
  });
});
