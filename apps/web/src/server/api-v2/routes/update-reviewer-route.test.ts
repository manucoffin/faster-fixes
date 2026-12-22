import { beforeEach, describe, expect, it, vi } from "vitest";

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
  code?: string;
  errors?: { pointer: string; code: string }[];
};

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

async function patch(
  id: string,
  body: unknown,
  contentType = "application/merge-patch+json",
) {
  const response = await apiV2App.request(
    apiV2Request(`/reviewers/${id}`, { method: "PATCH", body, contentType }),
  );
  return { response, body: (await response.json()) as ResponseBody };
}

let stored: ReturnType<typeof fakeReviewerTable>;

/** The stored Reviewer `id`, for assertions on what was written. */
function row(id: string) {
  return stored.find((candidate) => candidate.id === id)!;
}

beforeEach(() => {
  resetApiV2Doubles();
  inngestSend.mockClear();
  seedProjects([projectRow(PROJECT_ID), projectRow(OTHER_PROJECT_ID)]);
  stored = fakeReviewerTable([
    reviewerRow("reviewer_dana", { email: "dana@client.com" }),
    reviewerRow("reviewer_lee", { email: "lee@client.com" }),
    reviewerRow("reviewer_gone", { email: "gone@client.com", isActive: false }),
    reviewerRow("reviewer_video", { createdVia: "video" }),
    reviewerRow("reviewer_video_reachable", {
      createdVia: "video",
      email: "visitor@client.com",
      emailConfirmedAt: "2026-11-02T10:00:00.000Z",
      pendingEmail: "visitor@new.client.com",
    }),
    reviewerRow("reviewer_self_set", {
      email: "self@client.com",
      emailConfirmedAt: "2026-11-02T10:00:00.000Z",
      pendingEmail: "self@new.client.com",
    }),
    reviewerRow("reviewer_import", { createdVia: "import" }),
    reviewerRow("reviewer_other", { projectId: OTHER_PROJECT_ID }),
    reviewerRow("reviewer_elsewhere", { projectId: "project_of_another_org" }),
  ]);
  seedToken(["reviewers:write"]);
});

describe("PATCH /api/v2/reviewers/{id}", () => {
  it("renames the Reviewer and answers 200 with them whole, link included", async () => {
    const { response, body } = await patch("reviewer_dana", {
      name: "Dana W.",
    });

    expect(response.status).toBe(200);
    expect(body).toEqual({
      id: "reviewer_dana",
      project: { id: PROJECT_ID, name: `Project ${PROJECT_ID}` },
      name: "Dana W.",
      email: "dana@client.com",
      active: true,
      receives_emails: true,
      created_via: "member",
      video: null,
      link: expect.stringContaining(
        `ff_token=${row("reviewer_dana").rawToken}`,
      ),
      invited_at: null,
      created_at: "2026-10-20T09:00:00.000Z",
      updated_at: expect.any(String),
    });
    expect(row("reviewer_dana").name).toBe("Dana W.");
  });

  it("changes the address in lower case, and sends nothing nor changes the link", async () => {
    const before = row("reviewer_dana");
    const { token, linkGeneration } = before;

    const { response, body } = await patch("reviewer_dana", {
      email: "Dana@NewClient.com",
    });

    expect(response.status).toBe(200);
    expect(body.email).toBe("dana@newclient.com");
    expect(row("reviewer_dana")).toMatchObject({ token, linkGeneration });
    expect(inngestSend).not.toHaveBeenCalled();
  });

  it("removes the address with `email: null`", async () => {
    const { response, body } = await patch("reviewer_dana", { email: null });

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ email: null, receives_emails: false });
  });

  it("keeps the Reviewer's own address", async () => {
    const { response, body } = await patch("reviewer_dana", {
      email: "dana@client.com",
      name: "Dana",
    });

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ email: "dana@client.com", name: "Dana" });
  });

  it("deactivates with `active: false` and restores with `true`, keeping the link", async () => {
    const deactivated = await patch("reviewer_dana", { active: false });
    expect(deactivated.response.status).toBe(200);
    expect(deactivated.body).toMatchObject({
      active: false,
      receives_emails: false,
    });

    const restored = await patch("reviewer_dana", { active: true });
    expect(restored.body).toMatchObject({
      active: true,
      receives_emails: true,
    });
    expect(restored.body.link).toBe(deactivated.body.link);
  });

  it("accepts `application/json` as well", async () => {
    const { response } = await patch(
      "reviewer_dana",
      { name: "Dana" },
      "application/json",
    );

    expect(response.status).toBe(200);
  });

  it("changes nothing on an empty patch", async () => {
    const updatedAt = row("reviewer_dana").updatedAt;

    const { response, body } = await patch("reviewer_dana", {});

    expect(response.status).toBe(200);
    expect(body.updated_at).toBe(updatedAt.toISOString());
    expect(apiV2Prisma.reviewer.update).not.toHaveBeenCalled();
  });

  it.each([
    ["an active", "reviewer_lee", "lee@client.com", true],
    ["a deactivated", "reviewer_gone", "gone@client.com", false],
  ])(
    "answers 409 reviewer_email_taken naming %s holder, and applies no other field",
    async (_, holderId, email, active) => {
      const { response, body } = await patch("reviewer_dana", {
        name: "Renamed",
        email,
      });

      expect(response.status).toBe(409);
      expect(body).toMatchObject({
        code: "reviewer_email_taken",
        reviewer: { id: holderId, name: `Reviewer ${holderId}`, active },
      });
      expect(row("reviewer_dana")).toMatchObject({
        name: "Reviewer reviewer_dana",
        email: "dana@client.com",
      });
    },
  );

  it("does not count a Reviewer of another Project as the holder", async () => {
    stored.push(
      reviewerRow("reviewer_twin", {
        projectId: OTHER_PROJECT_ID,
        email: "twin@client.com",
      }),
    );

    const { response } = await patch("reviewer_dana", {
      email: "twin@client.com",
    });

    expect(response.status).toBe(200);
  });

  it("gives `receives_emails: false` to an address set again after it used the Stop link", async () => {
    stored.push(
      reviewerRow("reviewer_stopped", {
        email: "stopped@client.com",
        emailsStopped: true,
      }),
    );
    await patch("reviewer_stopped", { email: null });

    const { body } = await patch("reviewer_stopped", {
      email: "stopped@client.com",
    });

    expect(body).toMatchObject({
      email: "stopped@client.com",
      receives_emails: false,
    });
  });

  it.each(["reviewer_video", "reviewer_import"])(
    "answers 400 reviewer_not_editable on `name` and `email` of %s",
    async (id) => {
      const { response, body } = await patch(id, {
        name: "Someone",
        email: "someone@client.com",
        active: false,
      });

      expect(response.status).toBe(400);
      expect(body.code).toBe("reviewer_not_editable");
      expect(body.errors).toEqual([
        expect.objectContaining({
          pointer: "#/name",
          code: "reviewer_not_editable",
        }),
        expect.objectContaining({
          pointer: "#/email",
          code: "reviewer_not_editable",
        }),
      ]);
      expect(row(id).isActive).toBe(true);
    },
  );

  it("publishes a self-confirmed address as `email`, never the one awaiting confirmation", async () => {
    const { response, body } = await patch("reviewer_self_set", {});

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      email: "self@client.com",
      receives_emails: true,
    });
    expect(JSON.stringify(body)).not.toContain("self@new.client.com");
  });

  it("replaces what the Reviewer set and was confirming when the caller sets an address", async () => {
    const { response, body } = await patch("reviewer_self_set", {
      email: "team@client.com",
    });

    expect(response.status).toBe(200);
    expect(body.email).toBe("team@client.com");
    expect(row("reviewer_self_set")).toMatchObject({
      email: "team@client.com",
      pendingEmail: null,
      pendingEmailRequestedAt: null,
      emailConfirmedAt: null,
    });
  });

  it("removes the address of a `video` Reviewer with `email: null`", async () => {
    const { response, body } = await patch("reviewer_video_reachable", {
      email: null,
    });

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      email: null,
      receives_emails: false,
      created_via: "video",
    });
    expect(row("reviewer_video_reachable")).toMatchObject({
      email: null,
      pendingEmail: null,
      emailConfirmedAt: null,
    });
  });

  it("answers 400 reviewer_not_editable on an address for a `video` Reviewer, and changes nothing", async () => {
    const { response, body } = await patch("reviewer_video_reachable", {
      email: "other@client.com",
    });

    expect(response.status).toBe(400);
    expect(body.code).toBe("reviewer_not_editable");
    expect(body.errors).toEqual([
      expect.objectContaining({ pointer: "#/email" }),
    ]);
    expect(row("reviewer_video_reachable")).toMatchObject({
      email: "visitor@client.com",
      pendingEmail: "visitor@new.client.com",
    });
  });

  it.each(["reviewer_video", "reviewer_import"])(
    "deactivates %s with `active`",
    async (id) => {
      const { response, body } = await patch(id, { active: false });

      expect(response.status).toBe(200);
      expect(body).toMatchObject({ active: false, link: null });
    },
  );

  it.each([
    [{ project: OTHER_PROJECT_ID }, "#/project", "unknown_field"],
    [{ created_via: "api" }, "#/created_via", "unknown_field"],
    [{ name: null }, "#/name", "invalid_type"],
    [{ active: null }, "#/active", "invalid_type"],
    [{ name: "   " }, "#/name", "too_small"],
    [{ email: "not an address" }, "#/email", "invalid_format"],
  ])("refuses %j with 400 on its field", async (patchBody, pointer, code) => {
    const { response, body } = await patch("reviewer_dana", patchBody);

    expect(response.status).toBe(400);
    expect(body.errors).toEqual([expect.objectContaining({ pointer, code })]);
    expect(apiV2Prisma.reviewer.update).not.toHaveBeenCalled();
  });

  it("answers 404 for a Reviewer outside the token's chosen Projects", async () => {
    seedToken(["reviewers:write"], [PROJECT_ID]);

    const { response } = await patch("reviewer_other", { name: "Other" });

    expect(response.status).toBe(404);
    expect(row("reviewer_other").name).toBe("Reviewer reviewer_other");
  });

  it("answers 404 for a Reviewer of another Organization, and for an unknown id", async () => {
    expect(
      (await patch("reviewer_elsewhere", { name: "X" })).response.status,
    ).toBe(404);
    expect(
      (await patch("reviewer_missing", { name: "X" })).response.status,
    ).toBe(404);
    expect(apiV2Prisma.reviewer.update).not.toHaveBeenCalled();
  });

  it("answers 403 insufficient_scope without `reviewers:write`", async () => {
    seedToken(["reviewers:read"]);

    const { response, body } = await patch("reviewer_dana", { name: "Dana" });

    expect(response.status).toBe(403);
    expect(body.code).toBe("insufficient_scope");
    expect(row("reviewer_dana").name).toBe("Reviewer reviewer_dana");
  });
});
