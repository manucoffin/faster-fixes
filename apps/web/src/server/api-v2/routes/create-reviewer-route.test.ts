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
  errors?: { pointer: string; code: string }[];
};

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

async function post(body: unknown, headers?: Record<string, string>) {
  const response = await apiV2App.request(
    apiV2Request("/reviewers", { method: "POST", body, headers }),
  );
  return { response, body: (await response.json()) as ResponseBody };
}

/** The events that ask for an Invite email to leave. */
function inviteEvents() {
  return inngestSend.mock.calls
    .map(([event]) => event as { name: string; data: unknown })
    .filter((event) => event.name.includes("invite"));
}

let stored: ReturnType<typeof fakeReviewerTable>;

beforeEach(() => {
  resetApiV2Doubles();
  inngestSend.mockClear();
  seedProjects([projectRow(PROJECT_ID), projectRow(OTHER_PROJECT_ID)]);
  stored = fakeReviewerTable();
  seedToken(["reviewers:write"]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/v2/reviewers", () => {
  it("creates the Reviewer as `api` and answers 201 with a Location and their link", async () => {
    const { response, body } = await post({
      project: PROJECT_ID,
      name: "Dana Whitfield",
    });

    expect(response.status).toBe(201);
    expect(response.headers.get("Location")).toBe(
      `/api/v2/reviewers/${body.id}`,
    );
    expect(body).toEqual({
      id: stored[0]!.id,
      project: { id: PROJECT_ID, name: `Project ${PROJECT_ID}` },
      name: "Dana Whitfield",
      email: null,
      active: true,
      receives_emails: false,
      created_via: "api",
      video: null,
      link: expect.stringMatching(
        new RegExp(`^https://${PROJECT_ID}\\.example\\.com/?\\?ff_token=`),
      ),
      invited_at: null,
      created_at: expect.any(String),
      updated_at: expect.any(String),
      invite: null,
    });
    expect(stored[0]!.createdVia).toBe("api");
    expect(inviteEvents()).toEqual([]);
  });

  it("never returns the bare Reviewer token outside the link, nor its hash", async () => {
    const { body } = await post({ project: PROJECT_ID, name: "Dana" });

    const token = new URL(body.link as string).searchParams.get("ff_token")!;
    const { link, ...rest } = body;
    expect(link).toContain(token);
    expect(JSON.stringify(rest)).not.toContain(token);
    expect(JSON.stringify(body)).not.toContain(stored[0]!.token);
  });

  it("stores the address in lower case and sends nothing without `send_invite`", async () => {
    const { response, body } = await post({
      project: PROJECT_ID,
      name: "Dana",
      email: "Dana@Client.com",
    });

    expect(response.status).toBe(201);
    expect(body).toMatchObject({
      email: "dana@client.com",
      receives_emails: true,
      invite: null,
    });
    expect(inviteEvents()).toEqual([]);
  });

  it("sends the Invite email with the creation, as the token", async () => {
    const { response, body } = await post({
      project: PROJECT_ID,
      name: "Dana",
      email: "dana@client.com",
      send_invite: true,
    });

    expect(response.status).toBe(201);
    expect(body.invite).toEqual({ sent: true, reason: null, resets_at: null });
    expect(body.invited_at).toEqual(expect.any(String));
    // No inviter: the email has no Reply-To and says answers are not read.
    expect(inviteEvents()).toEqual([
      expect.objectContaining({ data: { reviewerId: body.id } }),
    ]);
  });

  it("answers 400 on `email` for `send_invite` without an address, and creates nothing", async () => {
    const { response, body } = await post({
      project: PROJECT_ID,
      name: "Dana",
      send_invite: true,
    });

    expect(response.status).toBe(400);
    expect(body.errors).toEqual([
      expect.objectContaining({ pointer: "#/email", code: "required" }),
    ]);
    expect(apiV2Prisma.reviewer.create).not.toHaveBeenCalled();
  });

  it.each([
    ["a missing project", { name: "Dana" }, "#/project"],
    ["a blank name", { project: PROJECT_ID, name: "  " }, "#/name"],
    [
      "an email that is not an address",
      { project: PROJECT_ID, name: "Dana", email: "dana" },
      "#/email",
    ],
    [
      "an unknown field",
      { project: PROJECT_ID, name: "Dana", created_via: "member" },
      "#/created_via",
    ],
  ])("answers 400 on its field for %s", async (_case, payload, pointer) => {
    const { response, body } = await post(payload);

    expect(response.status).toBe(400);
    expect(body.errors?.map((error) => error.pointer)).toContain(pointer);
    expect(apiV2Prisma.reviewer.create).not.toHaveBeenCalled();
  });

  it.each([
    ["an active", true],
    ["a deactivated", false],
  ])(
    "answers 409 reviewer_email_taken naming %s holder, and creates nothing",
    async (_case, isActive) => {
      const holder = reviewerRow("reviewer_holder", {
        email: "dana@client.com",
        isActive,
      });
      stored = fakeReviewerTable([holder]);

      const { response, body } = await post({
        project: PROJECT_ID,
        name: "Dana",
        email: "DANA@client.com",
        send_invite: true,
      });

      expect(response.status).toBe(409);
      expect(body).toMatchObject({
        code: "reviewer_email_taken",
        reviewer: { id: holder.id, name: holder.name, active: isActive },
      });
      expect(apiV2Prisma.reviewer.create).not.toHaveBeenCalled();
      expect(inviteEvents()).toEqual([]);
    },
  );

  it("answers 404 for a Project outside the token's coverage, and creates nothing", async () => {
    seedToken(["reviewers:write"], [OTHER_PROJECT_ID]);

    const { response, body } = await post({
      project: PROJECT_ID,
      name: "Dana",
    });

    expect(response.status).toBe(404);
    expect(body.code).toBe("not_found");
    expect(apiV2Prisma.reviewer.create).not.toHaveBeenCalled();
  });

  it("answers 404 for a Project that does not exist", async () => {
    const { response } = await post({ project: "project_gone", name: "Dana" });

    expect(response.status).toBe(404);
  });

  it("answers 403 insufficient_scope without `reviewers:write`", async () => {
    seedToken(["reviewers:read"]);

    const { response, body } = await post({
      project: PROJECT_ID,
      name: "Dana",
    });

    expect(response.status).toBe(403);
    expect(body.code).toBe("insufficient_scope");
  });

  it("replays the first answer for a repeated `Idempotency-Key`, with one Reviewer and one email", async () => {
    const payload = {
      project: PROJECT_ID,
      name: "Dana",
      email: "dana@client.com",
      send_invite: true,
    };
    const headers = { "Idempotency-Key": "onboard-dana" };

    const first = await post(payload, headers);
    const second = await post(payload, headers);

    expect(second.response.status).toBe(201);
    expect(second.response.headers.get("Idempotent-Replayed")).toBe("true");
    expect(second.body).toEqual(first.body);
    expect(stored).toHaveLength(1);
    expect(inviteEvents()).toHaveLength(1);
  });

  describe("on the cloud, when a ceiling stops the Invite email", () => {
    beforeEach(() => {
      vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    });

    it("creates the Reviewer and reports the Invite email ceiling", async () => {
      // The request budget is charged first, then the Invite email ceiling.
      apiV2Prisma.$queryRaw
        .mockResolvedValueOnce([{ count: 1, lastRequest: BigInt(Date.now()) }])
        .mockResolvedValueOnce([
          { count: 100_000, lastRequest: BigInt(Date.now() - 1_800_000) },
        ]);

      const { response, body } = await post({
        project: PROJECT_ID,
        name: "Dana",
        email: "dana@client.com",
        send_invite: true,
      });

      expect(response.status).toBe(201);
      expect(stored).toHaveLength(1);
      expect(body.invite).toEqual({
        sent: false,
        reason: "invite_email_ceiling_reached",
        resets_at: expect.any(String),
      });
      expect(body.invited_at).toBeNull();
      expect(inviteEvents()).toEqual([]);
    });

    it("creates the Reviewer and reports the Email ceiling", async () => {
      apiV2Prisma.emailCeilingUnit.count.mockResolvedValue(1_000_000);

      const { response, body } = await post({
        project: PROJECT_ID,
        name: "Dana",
        email: "dana@client.com",
        send_invite: true,
      });

      expect(response.status).toBe(201);
      expect(stored).toHaveLength(1);
      expect(body.invite).toEqual({
        sent: false,
        reason: "email_ceiling_reached",
        resets_at: expect.any(String),
      });
      expect(inviteEvents()).toEqual([]);
    });
  });
});
