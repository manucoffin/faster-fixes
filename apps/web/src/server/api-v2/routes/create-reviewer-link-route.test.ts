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
  link?: string | null;
  invite?: unknown;
};

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

async function post(
  id: string,
  body?: unknown,
  headers?: Record<string, string>,
) {
  const response = await apiV2App.request(
    apiV2Request(`/reviewers/${id}/link`, { method: "POST", body, headers }),
  );
  return { response, body: (await response.json()) as ResponseBody };
}

function inviteEvents() {
  return inngestSend.mock.calls
    .map(([event]) => event as { name: string; data: unknown })
    .filter((event) => event.name.includes("invite"));
}

const DANA = "reviewer_dana";

let stored: ReturnType<typeof fakeReviewerTable>;

function seedDana(overrides: Parameters<typeof reviewerRow>[1] = {}) {
  stored = fakeReviewerTable([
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

describe("POST /api/v2/reviewers/{id}/link", () => {
  it("replaces the link and every Feedback link, answers 200 with the new link and sends nothing", async () => {
    const dana = seedDana();
    const previous = { token: dana.token, generation: dana.linkGeneration };

    const { response, body } = await post(DANA);

    expect(response.status).toBe(200);
    expect(response.headers.get("Location")).toBeNull();
    expect(body).toMatchObject({ id: DANA, invite: null });
    expect(dana.token).not.toBe(previous.token);
    expect(dana.linkGeneration).not.toBe(previous.generation);
    const token = new URL(body.link!).searchParams.get("ff_token")!;
    expect(token).not.toBe(dana.rawToken);
    expect(JSON.stringify(body)).not.toContain(dana.token);
    expect(inviteEvents()).toEqual([]);
  });

  it("sends the new link by Invite email with `send_invite`, even within 24 hours of the last one", async () => {
    const dana = seedDana();
    Object.assign(dana, {
      invitedAt: new Date(Date.now() - 60 * 60 * 1000),
      invitedLinkGeneration: dana.linkGeneration,
    });

    const { response, body } = await post(DANA, { send_invite: true });

    expect(response.status).toBe(200);
    expect(body.invite).toEqual({ sent: true, reason: null, resets_at: null });
    expect(inviteEvents()).toEqual([
      expect.objectContaining({ data: { reviewerId: DANA } }),
    ]);
  });

  it.each([
    ["reviewer_inactive", { isActive: false }],
    ["reviewer_has_no_email", { email: null }],
    ["reviewer_emails_stopped", { emailsStopped: true }],
  ] as const)(
    "answers 400 %s with `send_invite`, and the previous link keeps working",
    async (code, overrides) => {
      const dana = seedDana(overrides);
      const previous = { token: dana.token, generation: dana.linkGeneration };

      const { response, body } = await post(DANA, { send_invite: true });

      expect(response.status).toBe(400);
      expect(body.code).toBe(code);
      expect(dana.token).toBe(previous.token);
      expect(dana.linkGeneration).toBe(previous.generation);
      expect(apiV2Prisma.reviewer.update).not.toHaveBeenCalled();
      expect(inviteEvents()).toEqual([]);
    },
  );

  it.each(["video", "import"] as const)(
    "answers 400 reviewer_has_no_link for a `%s` Reviewer",
    async (createdVia) => {
      seedDana({ createdVia });

      const { response, body } = await post(DANA);

      expect(response.status).toBe(400);
      expect(body.code).toBe("reviewer_has_no_link");
      expect(apiV2Prisma.reviewer.update).not.toHaveBeenCalled();
    },
  );

  it("answers 400 on an unknown field", async () => {
    seedDana();

    const { response, body } = await post(DANA, { active: true });

    expect(response.status).toBe(400);
    expect(body.code).toBe("validation_failed");
    expect(apiV2Prisma.reviewer.update).not.toHaveBeenCalled();
  });

  it("answers 404 for a Reviewer outside the token's coverage, and replaces nothing", async () => {
    seedDana();
    seedToken(["reviewers:write"], [OTHER_PROJECT_ID]);

    const { response } = await post(DANA);

    expect(response.status).toBe(404);
    expect(apiV2Prisma.reviewer.update).not.toHaveBeenCalled();
  });

  it("answers 404 for a Reviewer that does not exist", async () => {
    stored = fakeReviewerTable();

    const { response } = await post("reviewer_gone");

    expect(response.status).toBe(404);
  });

  it("answers 403 insufficient_scope without `reviewers:write`", async () => {
    seedDana();
    seedToken(["reviewers:read"]);

    const { response, body } = await post(DANA);

    expect(response.status).toBe(403);
    expect(body.code).toBe("insufficient_scope");
  });

  it("replays the first answer for a repeated `Idempotency-Key`, replacing the link once", async () => {
    seedDana();
    const headers = { "Idempotency-Key": "rotate-dana" };

    const first = await post(DANA, { send_invite: true }, headers);
    const second = await post(DANA, { send_invite: true }, headers);

    expect(second.response.status).toBe(200);
    expect(second.response.headers.get("Idempotent-Replayed")).toBe("true");
    expect(second.body).toEqual(first.body);
    expect(apiV2Prisma.reviewer.update).toHaveBeenCalledTimes(1);
    expect(inviteEvents()).toHaveLength(1);
  });

  describe("on the cloud, when a ceiling stops the Invite email", () => {
    beforeEach(() => {
      vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    });

    it("issues the link and reports the Invite email ceiling", async () => {
      const dana = seedDana();
      const previous = dana.linkGeneration;
      // The request budget is charged first, then the Invite email ceiling.
      apiV2Prisma.$queryRaw
        .mockResolvedValueOnce([{ count: 1, lastRequest: BigInt(Date.now()) }])
        .mockResolvedValueOnce([
          { count: 100_000, lastRequest: BigInt(Date.now() - 1_800_000) },
        ]);

      const { response, body } = await post(DANA, { send_invite: true });

      expect(response.status).toBe(200);
      expect(dana.linkGeneration).not.toBe(previous);
      expect(body.invite).toEqual({
        sent: false,
        reason: "invite_email_ceiling_reached",
        resets_at: expect.any(String),
      });
      expect(inviteEvents()).toEqual([]);
    });

    it("issues the link and reports the Email ceiling", async () => {
      const dana = seedDana();
      const previous = dana.linkGeneration;
      apiV2Prisma.emailCeilingUnit.count.mockResolvedValue(1_000_000);

      const { response, body } = await post(DANA, { send_invite: true });

      expect(response.status).toBe(200);
      expect(dana.linkGeneration).not.toBe(previous);
      expect(body.invite).toEqual({
        sent: false,
        reason: "email_ceiling_reached",
        resets_at: expect.any(String),
      });
      expect(inviteEvents()).toEqual([]);
    });
  });
});
