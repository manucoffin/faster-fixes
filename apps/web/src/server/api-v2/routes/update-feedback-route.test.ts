import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  LEGACY_API_TOKEN,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn(async () => "https://assets.example.test/signed"),
}));

// Tracker syncs, Notification channels and Webhook Deliveries fan out from
// the `feedback/status-changed` event.
const inngestSend = vi.fn();
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

const { apiV2App } = await import("../app");

const FEEDBACK_ID = "11111111-1111-4111-8111-111111111111";

/** The one Feedback the fake database holds; the guarded write changes it. */
let stored: Record<string, unknown> & { id: string; status: string };

function storedRow(status: string) {
  return {
    id: FEEDBACK_ID,
    projectId: PROJECT_ID,
    project: { id: PROJECT_ID, name: "Marketing site" },
    status,
    description: "The save button does nothing",
    videoId: null,
    pageUrl: "https://client.test/settings",
    startMs: null,
    endMs: null,
    frameX: null,
    frameY: null,
    frameWidth: null,
    frameHeight: null,
    selector: "#save",
    clickX: null,
    clickY: null,
    viewportWidth: null,
    viewportHeight: null,
    browserName: null,
    browserVersion: null,
    os: null,
    screenshot: null,
    metadata: null,
    diagnosticTrail: null,
    customMetadata: null,
    reviewer: { id: "reviewer_1", name: "Dana", linkGeneration: "gen_1" },
    origin: "widget",
    priority: null as number | null,
    dueDate: null as Date | null,
    labels: [] as { label: { id: string; name: string } }[],
    awaitingReplySince: null as Date | null,
    replyAnsweredAt: null as Date | null,
    video: null,
    recording: null,
    recordingId: null,
    recordingDurationMs: null,
    recordingFormatVersion: null,
    recordingForm: null,
    recordingSteps: null,
    recordingStepsVersion: null,
    attachments: [],
    transcript: null,
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
    updatedAt: new Date("2026-12-14T10:00:00.000Z"),
  };
}

type Where = {
  id: string | { in: string[] };
  projectId?: { in: string[] };
  status?: { in: string[] };
};

/** Filtered the way Postgres would: id, covered Projects, guarded Status. */
function matchesStored(where: Where) {
  const ids = typeof where.id === "string" ? [where.id] : where.id.in;
  return (
    ids.includes(stored.id) &&
    (!where.projectId || where.projectId.in.includes(PROJECT_ID)) &&
    (!where.status || where.status.in.includes(stored.status))
  );
}

function patchRequest(
  body: unknown,
  { token, contentType }: { token?: string | null; contentType?: string } = {},
) {
  return apiV2App.request(
    apiV2Request(`/feedbacks/${FEEDBACK_ID}`, {
      method: "PATCH",
      body,
      token,
      contentType: contentType ?? "application/merge-patch+json",
    }),
  );
}

type ResponseBody = Record<string, unknown> & {
  code: string;
  detail: string;
  errors: unknown[];
};

async function readBody(response: Response) {
  return (await response.json()) as ResponseBody;
}

beforeEach(() => {
  resetApiV2Doubles();
  stored = storedRow("new");

  apiV2Prisma.feedback.findFirst.mockImplementation(
    async ({ where }: { where: Where }) =>
      matchesStored(where) ? { ...stored } : null,
  );
  apiV2Prisma.feedback.findMany.mockImplementation(
    async ({ where }: { where: Where }) =>
      matchesStored(where) ? [{ id: stored.id, status: stored.status }] : [],
  );
  apiV2Prisma.feedback.updateManyAndReturn.mockImplementation(
    async ({ where, data }: { where: Where; data: { status: string } }) => {
      if (!matchesStored(where)) return [];
      stored = { ...stored, ...data };
      return [{ id: stored.id, reviewerId: "reviewer_1" }];
    },
  );
  apiV2Prisma.feedback.findUniqueOrThrow.mockImplementation(async () => ({
    id: stored.id,
    status: stored.status,
    updatedAt: stored.updatedAt,
  }));
  // Awaiting reply's own writes: "No reply needed" ends it.
  apiV2Prisma.feedback.updateMany.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: string; awaitingReplySince?: { not: null } };
      data: Record<string, unknown>;
    }) => {
      if (where.id !== stored.id) return { count: 0 };
      if (where.awaitingReplySince && stored.awaitingReplySince === null) {
        return { count: 0 };
      }
      stored = { ...stored, ...data };
      return { count: 1 };
    },
  );
  inngestSend.mockResolvedValue(undefined);
});

describe("PATCH /api/v2/feedbacks/{id}", () => {
  it("sets the Status and answers 200 with the full Feedback", async () => {
    const response = await patchRequest({ status: "resolved" });

    expect(response.status).toBe(200);
    expect(await readBody(response)).toMatchObject({
      id: FEEDBACK_ID,
      status: "resolved",
      description: "The save button does nothing",
      project: { id: PROJECT_ID, name: "Marketing site" },
      reviewer: { id: "reviewer_1", name: "Dana" },
      page_url: "https://client.test/settings",
    });
    expect(stored.status).toBe("resolved");
  });

  it("fans a real change out as one status-changed event attributed to the calling API token", async () => {
    apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "CI bot" });
    await patchRequest({ status: "archived" });

    expect(inngestSend).toHaveBeenCalledOnce();
    expect(inngestSend.mock.calls[0]?.[0]).toEqual([
      expect.objectContaining({
        name: "feedback/status-changed",
        data: {
          feedbackId: FEEDBACK_ID,
          newStatus: "archived",
          previousStatus: "new",
          actor: "agent",
          changedBy: { kind: "api", apiTokenId: API_TOKEN_ID, name: "CI bot" },
        },
      }),
    ]);
  });

  it("records the change in the Activity with the calling API token as Actor", async () => {
    apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "CI bot" });

    await patchRequest({ status: "archived" });

    expect(apiV2Prisma.activityEntry.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          feedbackId: FEEDBACK_ID,
          type: "feedback.status_changed",
          data: { previousStatus: "new", newStatus: "archived" },
          actorKind: "api",
          actorTokenId: API_TOKEN_ID,
          actorName: "CI bot",
        }),
      ],
    });
  });

  it("succeeds without fan-out when the Feedback already has the Status", async () => {
    stored = storedRow("resolved");

    const response = await patchRequest({ status: "resolved" });

    expect(response.status).toBe(200);
    expect((await readBody(response)).status).toBe("resolved");
    expect(inngestSend).not.toHaveBeenCalled();
    expect(apiV2Prisma.activityEntry.createMany).not.toHaveBeenCalled();
  });

  it("changes nothing when status is absent", async () => {
    const response = await patchRequest({});

    expect(response.status).toBe(200);
    expect((await readBody(response)).status).toBe("new");
    expect(apiV2Prisma.feedback.updateManyAndReturn).not.toHaveBeenCalled();
    expect(inngestSend).not.toHaveBeenCalled();
  });

  it("accepts a plain application/json body", async () => {
    const response = await patchRequest(
      { status: "resolved" },
      { contentType: "application/json" },
    );

    expect(response.status).toBe(200);
  });

  it("refuses an unknown field with a 400 pointing at it", async () => {
    const response = await patchRequest({
      status: "resolved",
      description: "Rewritten",
    });

    expect(response.status).toBe(400);
    expect((await readBody(response)).errors).toEqual([
      expect.objectContaining({
        pointer: "#/description",
        code: "unknown_field",
      }),
    ]);
    expect(stored.status).toBe("new");
  });

  it("refuses attachments: nothing is added to a Feedback after it was submitted", async () => {
    const response = await patchRequest({
      status: "resolved",
      attachments: ["attachment_1"],
    });

    expect(response.status).toBe(400);
    expect((await readBody(response)).errors).toEqual([
      expect.objectContaining({
        pointer: "#/attachments",
        code: "unknown_field",
      }),
    ]);
    expect(stored.status).toBe("new");
  });

  it("refuses `closed`, a Status v2 does not know", async () => {
    const response = await patchRequest({ status: "closed" });

    expect(response.status).toBe(400);
    expect((await readBody(response)).errors).toEqual([
      expect.objectContaining({ pointer: "#/status" }),
    ]);
  });

  it("refuses `null`: a Status cannot be cleared", async () => {
    const response = await patchRequest({ status: null });

    expect(response.status).toBe(400);
  });

  it("answers 404 for a Feedback outside the token's coverage", async () => {
    seedApiToken(
      apiTokenRow(undefined, { chosenProjectIds: [OTHER_PROJECT_ID] }),
    );

    const response = await patchRequest({ status: "resolved" });

    expect(response.status).toBe(404);
    expect((await readBody(response)).code).toBe("not_found");
    expect(stored.status).toBe("new");
    expect(inngestSend).not.toHaveBeenCalled();
  });

  it("answers 404 for an empty patch outside the token's coverage", async () => {
    seedApiToken(
      apiTokenRow(undefined, { chosenProjectIds: [OTHER_PROJECT_ID] }),
    );

    const response = await patchRequest({});

    expect(response.status).toBe(404);
  });

  it("lets a token holding only the legacy feedbacks:update_status set the Status", async () => {
    seedApiTokenScopes(["feedbacks:update_status"]);

    const response = await patchRequest({ status: "resolved" });

    expect(response.status).toBe(200);
    expect(stored.status).toBe("resolved");
  });

  it("lets a legacy ff_agent_ token set the Status", async () => {
    const response = await patchRequest(
      { status: "resolved" },
      { token: LEGACY_API_TOKEN },
    );

    expect(response.status).toBe(200);
  });

  it("refuses a token holding neither scope with 403 insufficient_scope", async () => {
    seedApiTokenScopes(["feedbacks:read", "feedbacks:create"]);

    const response = await patchRequest({ status: "resolved" });

    expect(response.status).toBe(403);
    expect((await readBody(response)).code).toBe("insufficient_scope");
    expect(stored.status).toBe("new");
  });

  it("answers 401 without a token", async () => {
    const response = await patchRequest(
      { status: "resolved" },
      { token: null },
    );

    expect(response.status).toBe(401);
  });

  describe("notify, with status", () => {
    /** The events sent, by name, across every `inngest.send`. */
    function sentEventNames() {
      return inngestSend.mock.calls.flatMap(([events]) =>
        (Array.isArray(events) ? events : [events]).map(
          (event: { name: string }) => event.name,
        ),
      );
    }

    it("announces a resolution to the Reviewer by default", async () => {
      const response = await patchRequest({ status: "resolved" });

      expect(response.status).toBe(200);
      expect(stored.resolutionNoticePending).toBe(true);
      expect(sentEventNames()).toContain("reviewer/notification.requested");
    });

    it("resolves without announcing anything with notify: false, and does not return it", async () => {
      const response = await patchRequest({
        status: "resolved",
        notify: false,
      });

      expect(response.status).toBe(200);
      const body = await readBody(response);
      expect(body.status).toBe("resolved");
      expect(body).not.toHaveProperty("notify");
      expect(stored.resolutionNoticePending).toBe(false);
      expect(sentEventNames()).toEqual(["feedback/status-changed"]);
    });

    it("refuses notify without status with a 400 pointing at it", async () => {
      const response = await patchRequest({ notify: false });

      expect(response.status).toBe(400);
      expect((await readBody(response)).errors).toEqual([
        expect.objectContaining({ pointer: "#/notify" }),
      ]);
      expect(apiV2Prisma.feedback.updateManyAndReturn).not.toHaveBeenCalled();
    });

    it("lets a token holding only the legacy feedbacks:update_status send it with status", async () => {
      seedApiTokenScopes(["feedbacks:update_status"]);

      const response = await patchRequest({
        status: "resolved",
        notify: false,
      });

      expect(response.status).toBe(200);
      expect(stored.status).toBe("resolved");
      expect(stored.resolutionNoticePending).toBe(false);
    });
  });

  describe("awaiting_reply: false, No reply needed", () => {
    beforeEach(() => {
      stored = {
        ...storedRow("new"),
        awaitingReplySince: new Date("2026-12-14T08:00:00.000Z"),
      };
      apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "CI bot" });
    });

    it("ends Awaiting reply and answers the Feedback without it", async () => {
      const response = await patchRequest({ awaiting_reply: false });

      expect(response.status).toBe(200);
      expect(await readBody(response)).toMatchObject({
        awaiting_reply: false,
        awaiting_reply_since: null,
        status: "new",
      });
      expect(stored.awaitingReplySince).toBeNull();
      expect(stored.replyAnsweredAt).toBeInstanceOf(Date);
    });

    it("records it in the Activity with the calling API token as Actor", async () => {
      await patchRequest({ awaiting_reply: false });

      expect(apiV2Prisma.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          feedbackId: FEEDBACK_ID,
          type: "feedback.reply_not_needed",
          actorKind: "api",
          actorTokenId: API_TOKEN_ID,
          actorName: "CI bot",
        }) as unknown,
      });
    });

    it("succeeds, changes nothing and records nothing on a Feedback not Awaiting reply", async () => {
      stored = storedRow("new");

      const response = await patchRequest({ awaiting_reply: false });

      expect(response.status).toBe(200);
      expect((await readBody(response)).awaiting_reply).toBe(false);
      expect(stored.replyAnsweredAt).toBeNull();
      expect(apiV2Prisma.activityEntry.create).not.toHaveBeenCalled();
    });

    it("refuses awaiting_reply: true with a 400 pointing at it", async () => {
      const response = await patchRequest({ awaiting_reply: true });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        code: "validation_failed",
        errors: [
          expect.objectContaining({
            pointer: "#/awaiting_reply",
            detail:
              "Only `false` is accepted: a Reply of the Reviewer starts Awaiting reply.",
          }),
        ],
      });
      expect(stored.awaitingReplySince).not.toBeNull();
    });

    it("refuses a token holding only the legacy feedbacks:update_status with 403", async () => {
      seedApiTokenScopes(["feedbacks:update_status"]);

      const response = await patchRequest({ awaiting_reply: false });

      expect(response.status).toBe(403);
      const body = await readBody(response);
      expect(body.code).toBe("insufficient_scope");
      expect(body.detail).toContain("`awaiting_reply`");
      expect(stored.awaitingReplySince).not.toBeNull();
    });

    it("answers 404 for a Feedback outside the token's coverage", async () => {
      seedApiToken(
        apiTokenRow(undefined, { chosenProjectIds: [OTHER_PROJECT_ID] }),
      );

      const response = await patchRequest({ awaiting_reply: false });

      expect(response.status).toBe(404);
      expect(stored.awaitingReplySince).not.toBeNull();
    });
  });

  describe("one feedback.updated per write", () => {
    beforeEach(() => {
      stored = {
        ...storedRow("new"),
        project: {
          id: PROJECT_ID,
          name: "Marketing site",
          organizationId: ORGANIZATION_ID,
        },
        assigneeId: null,
        assignee: null,
        awaitingReplySince: new Date("2026-12-14T08:00:00.000Z"),
      };
      apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "CI bot" });
      apiV2Prisma.feedback.update.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => {
          stored = { ...stored, ...data };
          return { id: stored.id };
        },
      );
    });

    /** The events sent, across every `inngest.send`. */
    function sentEvents() {
      type SentEvent = { name: string; data: Record<string, unknown> };
      return inngestSend.mock.calls.flatMap(([events]: unknown[]) =>
        (Array.isArray(events) ? events : [events]).map(
          (event) => event as SentEvent,
        ),
      );
    }

    it("announces a triage field and No reply needed once, with both changes and the token", async () => {
      const response = await patchRequest({
        priority: "high",
        awaiting_reply: false,
      });

      expect(response.status).toBe(200);
      expect(sentEvents()).toEqual([
        {
          name: "feedback/updated",
          data: {
            feedbackId: FEEDBACK_ID,
            changedBy: {
              kind: "api",
              apiTokenId: API_TOKEN_ID,
              name: "CI bot",
            },
            changes: {
              priority: { from: null, to: "high" },
              awaitingReply: { from: true, to: false },
            },
          },
        },
      ]);
      expect(
        apiV2Prisma.activityEntry.create.mock.calls.map(
          (call) => (call[0] as { data: { type: string } }).data.type,
        ),
      ).toEqual(["feedback.priority_changed", "feedback.reply_not_needed"]);
    });

    it("also announces the Status change of the same PATCH", async () => {
      await patchRequest({ priority: "high", status: "in_progress" });

      expect(sentEvents().map((event) => event.name)).toEqual([
        "feedback/updated",
        "feedback/status-changed",
      ]);
    });

    it("announces nothing for a value the Feedback already has", async () => {
      stored = { ...stored, priority: 3, awaitingReplySince: null };

      const response = await patchRequest({
        priority: "high",
        awaiting_reply: false,
      });

      expect(response.status).toBe(200);
      expect(inngestSend).not.toHaveBeenCalled();
    });

    it("keeps the write when the announcement fails", async () => {
      inngestSend.mockRejectedValue(new Error("Inngest is down"));

      const response = await patchRequest({ priority: "urgent" });

      expect(response.status).toBe(200);
      expect((await readBody(response)).priority).toBe("urgent");
    });
  });

  describe("assignee", () => {
    const ALEX = {
      id: "member_2",
      userId: "user_2",
      user: { name: "Alex Martin", email: "alex@example.test" },
    };

    beforeEach(() => {
      stored = {
        ...storedRow("new"),
        project: {
          id: PROJECT_ID,
          name: "Marketing site",
          organizationId: ORGANIZATION_ID,
        },
        assigneeId: null,
        assignee: null,
      };
      apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "CI bot" });
      // Only Alex is a Member of the token's Organization.
      apiV2Prisma.member.findFirst.mockImplementation(
        async ({ where }: { where: { id: string; organizationId: string } }) =>
          where.id === ALEX.id && where.organizationId === ORGANIZATION_ID
            ? ALEX
            : null,
      );
      apiV2Prisma.feedback.update.mockImplementation(
        async ({ data }: { data: { assigneeId: string | null } }) => {
          stored = {
            ...stored,
            ...data,
            assignee: data.assigneeId === ALEX.id ? ALEX : null,
          };
          return { id: stored.id };
        },
      );
    });

    it("hands the Feedback to a Member and answers it with its assignee", async () => {
      const response = await patchRequest({ assignee: ALEX.id });

      expect(response.status).toBe(200);
      expect((await readBody(response)).assignee).toBe(ALEX.id);
      expect(stored.assigneeId).toBe(ALEX.id);
    });

    it("records the change in the Activity with the calling API token as Actor", async () => {
      await patchRequest({ assignee: ALEX.id });

      expect(apiV2Prisma.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          feedbackId: FEEDBACK_ID,
          type: "feedback.assignee_changed",
          data: {
            previousAssignee: null,
            newAssignee: { id: "user_2", name: "Alex Martin" },
          },
          actorKind: "api",
          actorTokenId: API_TOKEN_ID,
          actorName: "CI bot",
        }) as unknown,
      });
    });

    it("assigns the Feedback to nobody with null", async () => {
      stored = { ...stored, assigneeId: ALEX.id, assignee: ALEX };

      const response = await patchRequest({ assignee: null });

      expect(response.status).toBe(200);
      expect((await readBody(response)).assignee).toBeNull();
      expect(stored.assigneeId).toBeNull();
    });

    it("writes nothing when the Member is already the assignee", async () => {
      stored = { ...stored, assigneeId: ALEX.id, assignee: ALEX };

      const response = await patchRequest({ assignee: ALEX.id });

      expect(response.status).toBe(200);
      expect(apiV2Prisma.feedback.update).not.toHaveBeenCalled();
      expect(apiV2Prisma.activityEntry.create).not.toHaveBeenCalled();
    });

    it("refuses an id that is no Member of the Organization with member_not_found on #/assignee", async () => {
      const response = await patchRequest({ assignee: "member_elsewhere" });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        code: "validation_failed",
        errors: [
          expect.objectContaining({
            pointer: "#/assignee",
            code: "member_not_found",
          }),
        ],
      });
      expect(stored.assigneeId).toBeNull();
    });

    it("changes nothing, Status and Awaiting reply included, when the assignee is refused", async () => {
      stored = {
        ...stored,
        awaitingReplySince: new Date("2026-12-14T08:00:00.000Z"),
      };

      const response = await patchRequest({
        status: "resolved",
        awaiting_reply: false,
        assignee: "member_elsewhere",
      });

      expect(response.status).toBe(400);
      expect(stored.status).toBe("new");
      expect(stored.awaitingReplySince).not.toBeNull();
      expect(apiV2Prisma.feedback.updateManyAndReturn).not.toHaveBeenCalled();
      expect(inngestSend).not.toHaveBeenCalled();
    });

    it("sets the assignee and the Status in one request", async () => {
      const response = await patchRequest({
        status: "in_progress",
        assignee: ALEX.id,
      });

      expect(response.status).toBe(200);
      expect(await readBody(response)).toMatchObject({
        status: "in_progress",
        assignee: ALEX.id,
      });
    });

    it("refuses a token holding only the legacy feedbacks:update_status with 403", async () => {
      seedApiTokenScopes(["feedbacks:update_status"]);

      const response = await patchRequest({
        status: "resolved",
        assignee: ALEX.id,
      });

      expect(response.status).toBe(403);
      const body = await readBody(response);
      expect(body.code).toBe("insufficient_scope");
      expect(body.detail).toContain("`assignee`");
      expect(stored.assigneeId).toBeNull();
      expect(stored.status).toBe("new");
    });

    it("answers 404 for a Feedback outside the token's coverage", async () => {
      seedApiToken(
        apiTokenRow(undefined, { chosenProjectIds: [OTHER_PROJECT_ID] }),
      );

      const response = await patchRequest({ assignee: ALEX.id });

      expect(response.status).toBe(404);
      expect(stored.assigneeId).toBeNull();
    });
  });

  describe("priority", () => {
    beforeEach(() => {
      stored = {
        ...storedRow("new"),
        project: {
          id: PROJECT_ID,
          name: "Marketing site",
          organizationId: ORGANIZATION_ID,
        },
        assigneeId: null,
        assignee: null,
      };
      apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "CI bot" });
      apiV2Prisma.feedback.update.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => {
          stored = { ...stored, ...data };
          return { id: stored.id };
        },
      );
    });

    it("sets the Priority and answers it by its word", async () => {
      const response = await patchRequest({ priority: "urgent" });

      expect(response.status).toBe(200);
      expect((await readBody(response)).priority).toBe("urgent");
    });

    it("records the change in the Activity with the calling API token as Actor", async () => {
      stored = { ...stored, priority: 3 };

      await patchRequest({ priority: "low" });

      expect(apiV2Prisma.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          feedbackId: FEEDBACK_ID,
          type: "feedback.priority_changed",
          data: { previousPriority: "high", newPriority: "low" },
          actorKind: "api",
          actorTokenId: API_TOKEN_ID,
          actorName: "CI bot",
        }) as unknown,
      });
    });

    it("removes the Priority with null", async () => {
      stored = { ...stored, priority: 3 };

      const response = await patchRequest({ priority: null });

      expect(response.status).toBe(200);
      expect((await readBody(response)).priority).toBeNull();
      expect(stored.priority).toBeNull();
    });

    it("writes nothing when the Feedback already has the Priority", async () => {
      stored = { ...stored, priority: 2 };

      const response = await patchRequest({ priority: "medium" });

      expect(response.status).toBe(200);
      expect(apiV2Prisma.feedback.update).not.toHaveBeenCalled();
      expect(apiV2Prisma.activityEntry.create).not.toHaveBeenCalled();
    });

    it("refuses a value that is no Priority with 400 on #/priority, and changes nothing", async () => {
      const response = await patchRequest({
        status: "resolved",
        priority: "critical",
      });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        code: "validation_failed",
        errors: [expect.objectContaining({ pointer: "#/priority" })],
      });
      expect(stored.status).toBe("new");
      expect(apiV2Prisma.feedback.update).not.toHaveBeenCalled();
    });

    it("sets the Priority and the Status in one request, writing only the Priority as a triage field", async () => {
      const response = await patchRequest({
        status: "in_progress",
        priority: "high",
      });

      expect(response.status).toBe(200);
      expect(await readBody(response)).toMatchObject({
        status: "in_progress",
        priority: "high",
      });
      expect(apiV2Prisma.feedback.update).toHaveBeenCalledWith({
        where: { id: FEEDBACK_ID },
        data: { priority: 3 },
      });
    });

    it("refuses a token holding only the legacy feedbacks:update_status with 403", async () => {
      seedApiTokenScopes(["feedbacks:update_status"]);

      const response = await patchRequest({
        status: "resolved",
        priority: "high",
      });

      expect(response.status).toBe(403);
      const body = await readBody(response);
      expect(body.code).toBe("insufficient_scope");
      expect(body.detail).toContain("`priority`");
      expect(stored.priority).toBeNull();
      expect(stored.status).toBe("new");
    });
  });

  describe("due_date", () => {
    beforeEach(() => {
      stored = {
        ...storedRow("new"),
        project: {
          id: PROJECT_ID,
          name: "Marketing site",
          organizationId: ORGANIZATION_ID,
        },
        assigneeId: null,
        assignee: null,
      };
      apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "CI bot" });
      apiV2Prisma.feedback.update.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => {
          stored = { ...stored, ...data };
          return { id: stored.id };
        },
      );
    });

    it("sets the due date and answers it as YYYY-MM-DD", async () => {
      const response = await patchRequest({ due_date: "2026-12-18" });

      expect(response.status).toBe(200);
      expect((await readBody(response)).due_date).toBe("2026-12-18");
      expect(stored.dueDate).toEqual(new Date("2026-12-18T00:00:00.000Z"));
    });

    it("records the change in the Activity with the calling API token as Actor", async () => {
      stored = { ...stored, dueDate: new Date("2026-12-11T00:00:00.000Z") };

      await patchRequest({ due_date: "2026-12-18" });

      expect(apiV2Prisma.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          feedbackId: FEEDBACK_ID,
          type: "feedback.due_date_changed",
          data: { previousDueDate: "2026-12-11", newDueDate: "2026-12-18" },
          actorKind: "api",
          actorTokenId: API_TOKEN_ID,
          actorName: "CI bot",
        }) as unknown,
      });
    });

    it("removes the due date with null", async () => {
      stored = { ...stored, dueDate: new Date("2026-12-11T00:00:00.000Z") };

      const response = await patchRequest({ due_date: null });

      expect(response.status).toBe(200);
      expect((await readBody(response)).due_date).toBeNull();
      expect(stored.dueDate).toBeNull();
    });

    it("accepts a date in the past", async () => {
      const response = await patchRequest({ due_date: "2020-01-31" });

      expect(response.status).toBe(200);
      expect((await readBody(response)).due_date).toBe("2020-01-31");
    });

    it.each(["2026-02-30", "2026-12-18T10:00:00Z", "18/12/2026", 20261218])(
      "refuses %s with 400 on #/due_date, and changes nothing",
      async (dueDate) => {
        const response = await patchRequest({
          status: "resolved",
          due_date: dueDate,
        });

        expect(response.status).toBe(400);
        expect(await readBody(response)).toMatchObject({
          code: "validation_failed",
          errors: [expect.objectContaining({ pointer: "#/due_date" })],
        });
        expect(stored.status).toBe("new");
        expect(apiV2Prisma.feedback.update).not.toHaveBeenCalled();
      },
    );

    it("keeps the due date when the Status changes", async () => {
      stored = { ...stored, dueDate: new Date("2026-12-11T00:00:00.000Z") };

      const response = await patchRequest({ status: "resolved" });

      expect(response.status).toBe(200);
      expect((await readBody(response)).due_date).toBe("2026-12-11");
    });

    it("refuses a token holding only the legacy feedbacks:update_status with 403", async () => {
      seedApiTokenScopes(["feedbacks:update_status"]);

      const response = await patchRequest({
        status: "resolved",
        due_date: "2026-12-18",
      });

      expect(response.status).toBe(403);
      const body = await readBody(response);
      expect(body.code).toBe("insufficient_scope");
      expect(body.detail).toContain("`due_date`");
      expect(stored.dueDate).toBeNull();
      expect(stored.status).toBe("new");
    });
  });

  describe("labels", () => {
    const BUG = { id: "label_bug", name: "Bug" };
    const COPY = { id: "label_copy", name: "Copy" };
    /** Eleven Labels of the Organization, one more than a Feedback carries. */
    const MANY = Array.from({ length: 11 }, (_, index) => ({
      id: `label_${index}`,
      name: `Label ${index}`,
    }));
    const ORGANIZATION_LABELS = [BUG, COPY, ...MANY];

    beforeEach(() => {
      stored = {
        ...storedRow("new"),
        project: {
          id: PROJECT_ID,
          name: "Marketing site",
          organizationId: ORGANIZATION_ID,
        },
        assigneeId: null,
        assignee: null,
      };
      apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "CI bot" });
      apiV2Prisma.label.findMany.mockImplementation(
        async ({
          where,
        }: {
          where: { id: { in: string[] }; organizationId: string };
        }) =>
          where.organizationId === ORGANIZATION_ID
            ? ORGANIZATION_LABELS.filter((label) =>
                where.id.in.includes(label.id),
              )
            : [],
      );
      // The nested write on the join rows, applied to the stored Feedback.
      apiV2Prisma.feedback.update.mockImplementation(
        async ({
          data: { labels, ...data },
        }: {
          data: Record<string, unknown> & {
            labels?: {
              deleteMany: { labelId: { in: string[] } };
              create: { labelId: string }[];
            };
          };
        }) => {
          const current = stored.labels as { label: { id: string } }[];
          const kept = labels
            ? current.filter(
                ({ label }) => !labels.deleteMany.labelId.in.includes(label.id),
              )
            : current;
          const added = (labels?.create ?? []).map(({ labelId }) => ({
            label: ORGANIZATION_LABELS.find((label) => label.id === labelId)!,
          }));
          stored = { ...stored, ...data, labels: [...kept, ...added] };
          return { id: stored.id };
        },
      );
    });

    function storedLabelIds() {
      return (stored.labels as { label: { id: string } }[])
        .map(({ label }) => label.id)
        .sort();
    }

    it("replaces the whole list and answers the Labels by id", async () => {
      stored = { ...stored, labels: [{ label: COPY }] };

      const response = await patchRequest({ labels: [BUG.id] });

      expect(response.status).toBe(200);
      expect((await readBody(response)).labels).toEqual([BUG.id]);
      expect(storedLabelIds()).toEqual([BUG.id]);
    });

    it("records what was added and removed in the Activity with the calling API token as Actor", async () => {
      stored = { ...stored, labels: [{ label: COPY }] };

      await patchRequest({ labels: [BUG.id] });

      expect(apiV2Prisma.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          feedbackId: FEEDBACK_ID,
          type: "feedback.labels_changed",
          data: { added: [BUG], removed: [COPY] },
          actorKind: "api",
          actorTokenId: API_TOKEN_ID,
          actorName: "CI bot",
        }) as unknown,
      });
    });

    it("removes them all with []", async () => {
      stored = { ...stored, labels: [{ label: BUG }, { label: COPY }] };

      const response = await patchRequest({ labels: [] });

      expect(response.status).toBe(200);
      expect((await readBody(response)).labels).toEqual([]);
      expect(storedLabelIds()).toEqual([]);
    });

    it("counts a repeated id once", async () => {
      const response = await patchRequest({
        labels: [BUG.id, BUG.id, COPY.id],
      });

      expect(response.status).toBe(200);
      expect(storedLabelIds()).toEqual([BUG.id, COPY.id]);
    });

    it("writes nothing when the Feedback already carries the same Labels", async () => {
      stored = { ...stored, labels: [{ label: BUG }, { label: COPY }] };

      const response = await patchRequest({ labels: [COPY.id, BUG.id] });

      expect(response.status).toBe(200);
      expect(apiV2Prisma.feedback.update).not.toHaveBeenCalled();
      expect(apiV2Prisma.activityEntry.create).not.toHaveBeenCalled();
    });

    it("refuses null with 400 on #/labels, and changes nothing", async () => {
      stored = { ...stored, labels: [{ label: BUG }] };

      const response = await patchRequest({ labels: null });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        code: "validation_failed",
        errors: [expect.objectContaining({ pointer: "#/labels" })],
      });
      expect(storedLabelIds()).toEqual([BUG.id]);
    });

    it("refuses an id that is no Label of the Organization with label_not_found on its pointer, and changes nothing, Status included", async () => {
      const response = await patchRequest({
        status: "resolved",
        labels: [BUG.id, "label_elsewhere"],
      });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        code: "validation_failed",
        errors: [
          expect.objectContaining({
            pointer: "#/labels/1",
            code: "label_not_found",
          }),
        ],
      });
      expect(storedLabelIds()).toEqual([]);
      expect(stored.status).toBe("new");
      expect(apiV2Prisma.feedback.update).not.toHaveBeenCalled();
      expect(inngestSend).not.toHaveBeenCalled();
    });

    it("refuses an eleventh Label with 400 on #/labels, and changes nothing, Status included", async () => {
      const response = await patchRequest({
        status: "resolved",
        labels: MANY.map((label) => label.id),
      });

      expect(response.status).toBe(400);
      expect(await readBody(response)).toMatchObject({
        code: "validation_failed",
        errors: [expect.objectContaining({ pointer: "#/labels" })],
      });
      expect(storedLabelIds()).toEqual([]);
      expect(stored.status).toBe("new");
      expect(apiV2Prisma.feedback.update).not.toHaveBeenCalled();
    });

    it("accepts ten Labels", async () => {
      const ten = MANY.slice(0, 10).map((label) => label.id);

      const response = await patchRequest({ labels: ten });

      expect(response.status).toBe(200);
      expect(storedLabelIds()).toEqual([...ten].sort());
    });

    it("keeps the Labels when the Status changes", async () => {
      stored = { ...stored, labels: [{ label: BUG }] };

      const response = await patchRequest({ status: "resolved" });

      expect(response.status).toBe(200);
      expect((await readBody(response)).labels).toEqual([BUG.id]);
    });

    it("refuses a token holding only the legacy feedbacks:update_status with 403", async () => {
      seedApiTokenScopes(["feedbacks:update_status"]);

      const response = await patchRequest({
        status: "resolved",
        labels: [BUG.id],
      });

      expect(response.status).toBe(403);
      const body = await readBody(response);
      expect(body.code).toBe("insufficient_scope");
      expect(body.detail).toContain("`labels`");
      expect(storedLabelIds()).toEqual([]);
      expect(stored.status).toBe("new");
    });
  });
});
