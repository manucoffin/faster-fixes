/**
 * Contract tests for the Stop link: its `POST` (the page's confirmation and a
 * mail client's one-click unsubscribe, rewritten here by the proxy) and its
 * page, which stops nothing. They assert on answers and on what a later email
 * would see.
 */

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type StoredReviewer = {
  id: string;
  isActive: boolean;
  email: string | null;
  stoppedEmailFingerprints: string[];
};

const reviewers = new Map<string, StoredReviewer>();

const prismaDouble = {
  reviewer: {
    findUnique: vi.fn(
      async ({ where }: { where: { id: string } }) =>
        reviewers.get(where.id) ?? null,
    ),
    update: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { stoppedEmailFingerprints: { push: string } };
      }) => {
        const row = reviewers.get(where.id)!;
        row.stoppedEmailFingerprints.push(data.stoppedEmailFingerprints.push);
        return row;
      },
    ),
  },
  $queryRaw: vi.fn(),
};

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));

const { POST } = await import("./route");
const { default: StopLinkPage } =
  await import("@/app/stop/[reviewerId]/[secret]/page");
const { canEmailReviewer, signStopLink } =
  await import("@/app/_domains/project/_helpers/stop-link");

const REVIEWER_ID = "reviewer_1";

function rateLimitRow(count: number) {
  return [{ count, lastRequest: BigInt(Date.now() - 1_800_000) }];
}

function postStopLink(
  {
    reviewerId = REVIEWER_ID,
    secret = signStopLink(REVIEWER_ID),
  }: { reviewerId?: string; secret?: string } = {},
  init: { body?: string; headers?: Record<string, string> } = {},
) {
  return POST(
    new NextRequest(`https://app.test/stop/${reviewerId}/${secret}`, {
      method: "POST",
      ...init,
    }),
    { params: Promise.resolve({ reviewerId, secret }) },
  );
}

function openStopPage(secret = signStopLink(REVIEWER_ID)) {
  return StopLinkPage({
    params: Promise.resolve({ reviewerId: REVIEWER_ID, secret }),
    searchParams: Promise.resolve({}),
  });
}

function receivesEmails() {
  return canEmailReviewer(reviewers.get(REVIEWER_ID)!);
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  reviewers.clear();
  reviewers.set(REVIEWER_ID, {
    id: REVIEWER_ID,
    isActive: true,
    email: "client@example.com",
    stoppedEmailFingerprints: [],
  });
  prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(1));
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /stop/:reviewerId/:secret", () => {
  it("stops the emails on the page's confirmation", async () => {
    const response = await postStopLink();

    expect(response.status).toBe(200);
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(receivesEmails()).toBe(false);
  });

  it("stops the emails on a mail client's one-click unsubscribe", async () => {
    const response = await postStopLink(
      {},
      {
        body: "List-Unsubscribe=One-Click",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      },
    );

    expect(response.status).toBe(200);
    expect(receivesEmails()).toBe(false);
  });

  it("keeps the address on the Reviewer", async () => {
    await postStopLink();

    expect(reviewers.get(REVIEWER_ID)!.email).toBe("client@example.com");
  });

  it("gives every dead or malformed link the same neutral answer", async () => {
    const live = await (await postStopLink()).json();
    reviewers.get(REVIEWER_ID)!.stoppedEmailFingerprints = [];
    reviewers.set("reviewer_2", {
      id: "reviewer_2",
      isActive: true,
      email: null,
      stoppedEmailFingerprints: [],
    });

    const dead = [
      postStopLink({ secret: signStopLink("reviewer_9") }),
      postStopLink({ secret: "%%%" }),
      postStopLink({ reviewerId: "deleted", secret: signStopLink("deleted") }),
      postStopLink({
        reviewerId: "reviewer_2",
        secret: signStopLink("reviewer_2"),
      }),
    ];

    for (const response of await Promise.all(dead)) {
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(live);
    }
    expect(receivesEmails()).toBe(true);
  });

  it("says to try again later beyond 10 requests per hour per link", async () => {
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(11));

    const response = await postStopLink();

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).not.toBeNull();
    expect(receivesEmails()).toBe(true);
  });
});

describe("GET /stop/:reviewerId/:secret", () => {
  it("changes nothing when the link is opened", async () => {
    await openStopPage();

    expect(prismaDouble.reviewer.update).not.toHaveBeenCalled();
    expect(receivesEmails()).toBe(true);
  });

  it("shows a dead link the same confirmation as a live one", async () => {
    const live = (await openStopPage()) as { type: unknown };
    const dead = (await openStopPage("not-a-secret")) as { type: unknown };

    expect(dead.type).toBe(live.type);
  });

  it("says to try again later beyond 10 requests per hour per link", async () => {
    const live = (await openStopPage()) as { type: unknown };
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(11));

    const limited = (await openStopPage()) as { type: unknown };

    expect(limited.type).not.toBe(live.type);
  });
});
