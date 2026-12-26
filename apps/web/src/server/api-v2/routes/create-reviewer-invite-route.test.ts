import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  fakeReviewerTable,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  projectRow,
  resetApiV2Doubles,
  reviewerRow,
  seedApiToken,
  seedProjects,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const inngestSend = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

const { apiV2App } = await import("../app");

type ResponseBody = Record<string, unknown> & {
  id: string;
  code?: string;
  retry_after?: number;
  invite?: unknown;
};

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

async function post(id: string, headers?: Record<string, string>) {
  const response = await apiV2App.request(
    apiV2Request(`/reviewers/${id}/invite`, { method: "POST", headers }),
  );
  return { response, body: (await response.json()) as ResponseBody };
}

function inviteEvents() {
  return inngestSend.mock.calls
    .map(([event]) => event as { name: string; data: unknown })
    .filter((event) => event.name.includes("invite"));
}

const DANA = "reviewer_dana";
const HOUR = 60 * 60 * 1000;

function seedDana(overrides: Parameters<typeof reviewerRow>[1] = {}) {
  const stored = fakeReviewerTable([
    reviewerRow(DANA, { email: "dana@client.com", ...overrides }),
  ]);
  return stored[0]!;
}

beforeEach(() => {
  resetApiV2Doubles();
  inngestSend.mockClear();
  seedProjects([projectRow(PROJECT_ID), projectRow(OTHER_PROJECT_ID)]);
  seedToken(["reviewers:write"]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/v2/reviewers/{id}/invite", () => {
  it("sends the current link by Invite email and answers 200 with the Reviewer", async () => {
    const dana = seedDana();
    const generation = dana.linkGeneration;

    const { response, body } = await post(DANA);

    expect(response.status).toBe(200);
    expect(response.headers.get("Location")).toBeNull();
    expect(body).toMatchObject({
      id: DANA,
      invited_at: expect.any(String),
      invite: { sent: true, reason: null, resets_at: null },
    });
    expect(dana.linkGeneration).toBe(generation);
    expect(inviteEvents()).toEqual([
      expect.objectContaining({ data: { reviewerId: DANA } }),
    ]);
  });

  it("answers 429 invite_recently_sent with retry_after inside 24 hours, and sends nothing", async () => {
    const dana = seedDana();
    Object.assign(dana, {
      invitedAt: new Date(Date.now() - HOUR),
      invitedLinkGeneration: dana.linkGeneration,
    });

    const { response, body } = await post(DANA);

    expect(response.status).toBe(429);
    expect(body.code).toBe("invite_recently_sent");
    expect(body.retry_after).toBeGreaterThan(22 * 3600);
    expect(body.retry_after).toBeLessThanOrEqual(23 * 3600);
    expect(response.headers.get("Retry-After")).toBe(String(body.retry_after));
    expect(inviteEvents()).toEqual([]);
  });

  it.each([
    ["reviewer_inactive", { isActive: false }],
    ["reviewer_has_no_email", { email: null }],
    ["reviewer_emails_stopped", { emailsStopped: true }],
    ["reviewer_link_unavailable", { withEncryptedToken: false }],
    [
      "reviewer_link_unavailable",
      { createdVia: "open_origin", withEncryptedToken: false },
    ],
    ["reviewer_has_no_link", { createdVia: "video" }],
    ["reviewer_has_no_link", { createdVia: "import" }],
  ] as const)(
    "answers 400 %s (%#), and sends nothing",
    async (code, overrides) => {
      seedDana(overrides);

      const { response, body } = await post(DANA);

      expect(response.status).toBe(400);
      expect(body.code).toBe(code);
      expect(inviteEvents()).toEqual([]);
    },
  );

  it("answers 404 for a Reviewer outside the token's coverage, and sends nothing", async () => {
    seedDana();
    seedToken(["reviewers:write"], [OTHER_PROJECT_ID]);

    const { response } = await post(DANA);

    expect(response.status).toBe(404);
    expect(inviteEvents()).toEqual([]);
  });

  it("answers 403 insufficient_scope without `reviewers:write`", async () => {
    seedDana();
    seedToken(["reviewers:read"]);

    const { response, body } = await post(DANA);

    expect(response.status).toBe(403);
    expect(body.code).toBe("insufficient_scope");
  });

  it("replays the first answer for a repeated `Idempotency-Key`, with one email", async () => {
    seedDana();
    const headers = { "Idempotency-Key": "resend-dana" };

    const first = await post(DANA, headers);
    const second = await post(DANA, headers);

    expect(second.response.status).toBe(200);
    expect(second.response.headers.get("Idempotent-Replayed")).toBe("true");
    expect(second.body).toEqual(first.body);
    expect(inviteEvents()).toHaveLength(1);
  });

  describe("on the cloud", () => {
    beforeEach(() => {
      vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    });

    it("answers 429 invite_email_ceiling_reached at the Invite email ceiling", async () => {
      seedDana();
      apiV2Prisma.$queryRaw
        .mockResolvedValueOnce([{ count: 1, lastRequest: BigInt(Date.now()) }])
        .mockResolvedValueOnce([
          { count: 100_000, lastRequest: BigInt(Date.now() - 1_800_000) },
        ]);

      const { response, body } = await post(DANA);

      expect(response.status).toBe(429);
      expect(body.code).toBe("invite_email_ceiling_reached");
      expect(body.retry_after).toEqual(expect.any(Number));
      expect(response.headers.get("Retry-After")).toBe(
        String(body.retry_after),
      );
      expect(inviteEvents()).toEqual([]);
    });

    it("answers 200 with `sent: false` at the Email ceiling", async () => {
      seedDana();
      apiV2Prisma.emailCeilingUnit.count.mockResolvedValue(1_000_000);

      const { response, body } = await post(DANA);

      expect(response.status).toBe(200);
      expect(body.invite).toEqual({
        sent: false,
        reason: "email_ceiling_reached",
        resets_at: expect.any(String),
      });
      expect(body.invited_at).toBeNull();
      expect(inviteEvents()).toEqual([]);
    });
  });
});
