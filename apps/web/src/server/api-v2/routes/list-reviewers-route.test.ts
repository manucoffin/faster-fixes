import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Request,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  reviewerRow,
  seedApiToken,
  seedApiTokenScopes,
  seedReviewers,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

type ListBody = {
  data: Record<string, unknown>[];
  next_cursor: string | null;
};

async function list(query = "") {
  const response = await apiV2App.fetch(apiV2Request(`/reviewers${query}`));
  return {
    status: response.status,
    body: (await response.json()) as ListBody & { code?: string },
  };
}

const ids = (body: ListBody) => body.data.map(({ id }) => id);

const ORIGINS = ["member", "api", "open_origin", "video", "import"] as const;

/** One Reviewer of each origin, the newest last, plus one in each Project. */
function reviewersOfEachOrigin() {
  return ORIGINS.map((createdVia, index) =>
    reviewerRow(`reviewer_${createdVia}`, {
      createdVia,
      createdAt: `2026-10-0${index + 1}T09:00:00.000Z`,
    }),
  );
}

beforeEach(() => {
  resetApiV2Doubles();
  seedApiTokenScopes(["reviewers:read"]);
});

describe("GET /api/v2/reviewers", () => {
  it("lists the Reviewers of every origin, newest first, in snake_case", async () => {
    const rows = reviewersOfEachOrigin();
    seedReviewers(rows);

    const { status, body } = await list();

    expect(status).toBe(200);
    expect(Object.keys(body)).toEqual(["data", "next_cursor"]);
    expect(ids(body)).toEqual(
      [...ORIGINS].reverse().map((origin) => `reviewer_${origin}`),
    );
    expect(body.data.find(({ id }) => id === "reviewer_video")).toEqual({
      id: "reviewer_video",
      project: { id: PROJECT_ID, name: `Project ${PROJECT_ID}` },
      name: "Reviewer reviewer_video",
      email: null,
      active: true,
      receives_emails: false,
      created_via: "video",
      video: {
        id: "video_of_reviewer_video",
        title: "Video of reviewer_video",
      },
      link: null,
      invited_at: null,
      created_at: "2026-10-04T09:00:00.000Z",
      updated_at: "2026-10-04T09:00:00.000Z",
    });
  });

  it("needs reviewers:read, which reviewers:write alone does not give", async () => {
    seedApiTokenScopes(["reviewers:write"]);

    const { status, body } = await list();

    expect(status).toBe(403);
    expect(body.code).toBe("insufficient_scope");
  });

  it("shows link only to a token that also holds reviewers:write", async () => {
    const member = reviewerRow("reviewer_member");
    seedReviewers([member]);

    expect((await list()).body.data[0]?.link).toBeNull();

    seedApiTokenScopes(["reviewers:read", "reviewers:write"]);
    expect((await list()).body.data[0]?.link).toBe(
      `https://${PROJECT_ID}.example.com?ff_token=${member.rawToken}`,
    );
  });

  it("answers link null for a video and an import Reviewer and when it cannot be rebuilt, and keeps it for a deactivated one", async () => {
    seedApiTokenScopes(["reviewers:read", "reviewers:write"]);
    seedReviewers([
      ...reviewersOfEachOrigin(),
      reviewerRow("reviewer_legacy", { withEncryptedToken: false }),
      reviewerRow("reviewer_deactivated", { isActive: false }),
    ]);

    const { body } = await list();
    const linkOf = (id: string) =>
      body.data.find((reviewer) => reviewer.id === id)?.link;

    expect(linkOf("reviewer_video")).toBeNull();
    expect(linkOf("reviewer_import")).toBeNull();
    expect(linkOf("reviewer_legacy")).toBeNull();
    expect(linkOf("reviewer_member")).toEqual(expect.any(String));
    expect(linkOf("reviewer_api")).toEqual(expect.any(String));
    expect(linkOf("reviewer_deactivated")).toEqual(expect.any(String));
  });

  it("never hands out the bare Reviewer token, its hash, or a stopped address's fingerprint", async () => {
    seedApiTokenScopes(["reviewers:read", "reviewers:write"]);
    const row = reviewerRow("reviewer_stopped", {
      email: "dana@client.com",
      emailsStopped: true,
    });
    seedReviewers([row]);

    const { body } = await list();
    const text = JSON.stringify(body);
    const withoutLink = JSON.stringify({ ...body.data[0], link: null });

    expect(text.split(row.rawToken)).toHaveLength(2);
    expect(withoutLink).not.toContain(row.rawToken);
    expect(text).not.toContain(row.token);
    expect(row.stoppedEmailFingerprints).toHaveLength(1);
    for (const fingerprint of row.stoppedEmailFingerprints) {
      expect(text).not.toContain(fingerprint);
    }
    expect(text).not.toContain(String(row.tokenEncrypted));
  });

  it("computes receives_emails: active, with an address that did not use the Stop link", async () => {
    seedReviewers([
      reviewerRow("with_email", {
        email: "a@client.com",
        createdAt: "2026-10-04T00:00:00.000Z",
      }),
      reviewerRow("without_email", { createdAt: "2026-10-03T00:00:00.000Z" }),
      reviewerRow("stopped", {
        email: "b@client.com",
        emailsStopped: true,
        createdAt: "2026-10-02T00:00:00.000Z",
      }),
      reviewerRow("deactivated", {
        email: "c@client.com",
        isActive: false,
        createdAt: "2026-10-01T00:00:00.000Z",
      }),
    ]);

    const { body } = await list();

    expect(
      body.data.map(({ id, receives_emails }) => [id, receives_emails]),
    ).toEqual([
      ["with_email", true],
      ["without_email", false],
      ["stopped", false],
      ["deactivated", false],
    ]);
  });

  it("filters by one or several origins", async () => {
    seedReviewers(reviewersOfEachOrigin());

    const { body } = await list("?created_via=import,member");

    expect(ids(body)).toEqual(["reviewer_import", "reviewer_member"]);
  });

  it("refuses an unknown origin", async () => {
    const { status } = await list("?created_via=dashboard");

    expect(status).toBe(400);
  });

  it("filters by one address, compared in lower case", async () => {
    seedReviewers([
      reviewerRow("dana", { email: "dana@client.com" }),
      reviewerRow("sam", { email: "sam@client.com" }),
    ]);

    const { body } = await list("?email=Dana@Client.com");

    expect(ids(body)).toEqual(["dana"]);
  });

  it("filters by active, true or false", async () => {
    seedReviewers([
      reviewerRow("on", { createdAt: "2026-10-02T00:00:00.000Z" }),
      reviewerRow("off", {
        isActive: false,
        createdAt: "2026-10-01T00:00:00.000Z",
      }),
    ]);

    expect(ids((await list("?active=true")).body)).toEqual(["on"]);
    expect(ids((await list("?active=false")).body)).toEqual(["off"]);
    expect((await list("?active=yes")).status).toBe(400);
  });

  it("filters by one or several Projects, a Project outside the coverage adding nothing", async () => {
    seedApiToken({
      ...apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }),
      scopes: ["reviewers:read"],
    });
    seedReviewers([
      reviewerRow("in_covered", { projectId: PROJECT_ID }),
      reviewerRow("in_uncovered", { projectId: OTHER_PROJECT_ID }),
    ]);

    expect(ids((await list()).body)).toEqual(["in_covered"]);
    expect(ids((await list(`?project=${OTHER_PROJECT_ID}`)).body)).toEqual([]);
    expect(
      ids((await list(`?project=${PROJECT_ID},${OTHER_PROJECT_ID}`)).body),
    ).toEqual(["in_covered"]);
  });

  it("holds no Reviewer of another Organization", async () => {
    seedReviewers([
      reviewerRow("mine"),
      reviewerRow("theirs", { projectId: "project_of_another_org" }),
    ]);

    expect(ids((await list()).body)).toEqual(["mine"]);
  });

  it("pages through Reviewers sharing a timestamp without skipping or repeating one", async () => {
    const all = ["a", "b", "c"];
    seedReviewers(all.map((id) => reviewerRow(id)));

    const seen: unknown[] = [];
    let cursor: string | null = null;
    do {
      const { body }: { body: ListBody } = await list(
        `?limit=1&sort=updated_at${cursor ? `&cursor=${cursor}` : ""}`,
      );
      seen.push(...ids(body));
      cursor = body.next_cursor;
    } while (cursor);

    expect(seen).toEqual(all);
  });

  it("refuses a cursor sent with other filters", async () => {
    seedReviewers(["a", "b"].map((id) => reviewerRow(id)));
    const { body } = await list("?limit=1&active=true");

    const { status, body: problem } = await list(
      `?limit=1&active=false&cursor=${body.next_cursor}`,
    );

    expect(status).toBe(400);
    expect(problem.code).toBe("invalid_cursor");
  });

  it("refuses an unknown query parameter", async () => {
    const { status } = await list("?name=Dana");

    expect(status).toBe(400);
  });
});
