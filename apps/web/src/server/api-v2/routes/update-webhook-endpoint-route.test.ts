import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SubscriptionPlanName } from "@/app/_domains/subscription";

import {
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  fakeWebhookEndpointTable,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  webhookEndpointRow,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

// The URL check resolves the hostname; every name reaches a public address.
const lookup = vi.hoisted(() =>
  vi.fn(async () => [{ address: "93.184.216.34", family: 4 }]),
);
vi.mock("node:dns/promises", () => ({ lookup }));

const { apiV2App } = await import("../app");

type ResponseBody = Record<string, unknown> & {
  code: string;
  errors?: { pointer: string; code: string }[];
};

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

function onPlan(plan: SubscriptionPlanName | null) {
  apiV2Prisma.subscription.findFirst.mockResolvedValue(
    plan === null
      ? null
      : {
          plan,
          status: "active",
          periodEnd: new Date("2099-01-01T00:00:00.000Z"),
        },
  );
}

function patch(id: string, body: unknown) {
  return apiV2App.request(
    apiV2Request(`/webhook_endpoints/${id}`, {
      method: "PATCH",
      body,
      contentType: "application/merge-patch+json",
    }),
  );
}

async function bodyOf(response: Response) {
  return (await response.json()) as ResponseBody;
}

function seedEndpoints() {
  const rows = [
    {
      ...webhookEndpointRow("mine", {
        projects: [{ id: PROJECT_ID, name: "Project" }],
        disabledAt: "2026-12-05T09:00:00.000Z",
        disabledCause: "faster_fixes",
        failingSince: "2026-12-02T09:00:00.000Z",
      }),
      description: "Release tracker" as string | null,
    },
    webhookEndpointRow("legacy", { payloadVersion: 1 }),
    webhookEndpointRow("theirs", { organizationId: "organization_2" }),
  ];
  fakeWebhookEndpointTable(rows);
  return rows;
}

beforeEach(() => {
  resetApiV2Doubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  onPlan(SubscriptionPlanName.Agency);
  seedToken(["webhooks:write"]);
  apiV2Prisma.project.findMany.mockImplementation(
    async ({ where }: { where: { id: { in: string[] } } }) =>
      where.id.in
        .filter((id) => id === PROJECT_ID || id === OTHER_PROJECT_ID)
        .map((id) => ({ id })),
  );
  lookup.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("PATCH /api/v2/webhook_endpoints/{id}", () => {
  it("changes only the fields sent and answers 200 with the endpoint", async () => {
    seedEndpoints();

    const response = await patch("mine", {
      event_types: ["feedback.created", "feedback.updated"],
    });

    expect(response.status).toBe(200);
    expect(await bodyOf(response)).toEqual({
      id: "mine",
      url: "https://hooks.example.com/mine",
      description: "Release tracker",
      event_types: ["feedback.created", "feedback.updated"],
      projects: [PROJECT_ID],
      payload_version: 2,
      disabled: true,
      disabled_reason: "failing",
      disabled_at: "2026-12-05T09:00:00.000Z",
      failing_since: "2026-12-02T09:00:00.000Z",
      created_at: "2026-12-01T09:00:00.000Z",
      updated_at: expect.any(String),
    });
  });

  it("accepts application/json as well", async () => {
    seedEndpoints();

    const response = await apiV2App.request(
      apiV2Request("/webhook_endpoints/mine", {
        method: "PATCH",
        body: { description: "Dashboard" },
      }),
    );

    expect(response.status).toBe(200);
    expect((await bodyOf(response)).description).toBe("Dashboard");
  });

  it("clears the description with null", async () => {
    seedEndpoints();

    const body = await bodyOf(await patch("mine", { description: null }));

    expect(body.description).toBeNull();
  });

  it("covers every Project with projects null, and a chosen list again", async () => {
    seedEndpoints();

    const all = await bodyOf(await patch("mine", { projects: null }));
    expect(all.projects).toBeNull();

    const chosen = await bodyOf(
      await patch("mine", { projects: [OTHER_PROJECT_ID] }),
    );
    expect(chosen.projects).toEqual([OTHER_PROJECT_ID]);
  });

  it("checks a changed URL, and not the URL it already has", async () => {
    seedEndpoints();

    await patch("mine", { url: "https://hooks.example.com/mine" });
    expect(lookup).not.toHaveBeenCalled();

    const response = await patch("mine", {
      url: "https://hooks.example.com/new",
    });
    expect(response.status).toBe(200);
    expect(lookup).toHaveBeenCalled();
    expect((await bodyOf(response)).url).toBe("https://hooks.example.com/new");
  });

  it("lets a version 1 endpoint be edited within its catalogue", async () => {
    seedEndpoints();

    const response = await patch("legacy", {
      event_types: ["feedback.status_changed"],
    });

    expect(response.status).toBe(200);
    expect(await bodyOf(response)).toMatchObject({
      event_types: ["feedback.status_changed"],
      payload_version: 1,
    });
  });

  it.each(["feedback.updated", "comment.created"])(
    "refuses %s on a version 1 endpoint with a 400, writing nothing",
    async (type) => {
      seedEndpoints();

      const response = await patch("legacy", {
        description: "Kept out",
        event_types: ["feedback.created", type],
      });

      expect(response.status).toBe(400);
      expect((await bodyOf(response)).errors).toEqual([
        expect.objectContaining({ pointer: "#/event_types/1" }),
      ]);
      expect(apiV2Prisma.webhookEndpoint.update).not.toHaveBeenCalled();
    },
  );

  describe("body", () => {
    it.each([
      ["a read-only field", { payload_version: 1 }, "#/payload_version"],
      [
        "the Disabled state, owned by another operation",
        { disabled_at: null },
        "#/disabled_at",
      ],
      ["an unknown field", { secret: "x" }, "#/secret"],
    ])("refuses %s", async (_, body, pointer) => {
      seedEndpoints();

      const response = await patch("mine", body);

      expect(response.status).toBe(400);
      expect((await bodyOf(response)).errors).toEqual([
        expect.objectContaining({ pointer, code: "unknown_field" }),
      ]);
    });

    it.each([
      ["url", { url: null }, "#/url"],
      ["event_types", { event_types: null }, "#/event_types"],
      ["an empty projects list", { projects: [] }, "#/projects"],
    ])("refuses null or empty on %s", async (_, body, pointer) => {
      seedEndpoints();

      const response = await patch("mine", body);

      expect(response.status).toBe(400);
      expect((await bodyOf(response)).errors?.[0]?.pointer).toBe(pointer);
    });

    it("writes nothing when one field is refused", async () => {
      seedEndpoints();

      const response = await patch("mine", {
        description: "Dashboard",
        url: "http://hooks.example.com/new",
      });

      expect(response.status).toBe(400);
      expect((await bodyOf(response)).errors).toEqual([
        expect.objectContaining({ pointer: "#/url", code: "https_required" }),
      ]);
      expect(apiV2Prisma.webhookEndpoint.update).not.toHaveBeenCalled();
    });

    it("points at the item of projects that is no Project of the Organization", async () => {
      seedEndpoints();

      const response = await patch("mine", {
        projects: [PROJECT_ID, "project_elsewhere"],
      });

      expect(response.status).toBe(400);
      expect((await bodyOf(response)).errors).toEqual([
        expect.objectContaining({
          pointer: "#/projects/1",
          code: "project_not_found",
        }),
      ]);
    });
  });

  describe("disabled", () => {
    it("disables an endpoint with disabled_reason manual and records the token", async () => {
      const [, legacy] = seedEndpoints();

      const response = await patch("legacy", { disabled: true });

      expect(response.status).toBe(200);
      expect(await bodyOf(response)).toMatchObject({
        disabled: true,
        disabled_reason: "manual",
        disabled_at: expect.any(String),
      });
      expect(legacy).toMatchObject({
        disabledCause: "member",
        disabledById: null,
        disabledByTokenId: API_TOKEN_ID,
        disabledByTokenName: "Release bot",
      });
    });

    it("enables an endpoint Faster Fixes disabled and restarts the health clock", async () => {
      const [mine] = seedEndpoints();

      const response = await patch("mine", { disabled: false });

      expect(response.status).toBe(200);
      expect(await bodyOf(response)).toMatchObject({
        disabled: false,
        disabled_reason: null,
        disabled_at: null,
        failing_since: null,
      });
      expect(mine).toMatchObject({ failureEmailSent: false });
    });

    it("applies it with other fields", async () => {
      seedEndpoints();

      const response = await patch("legacy", {
        description: "Paused for the release",
        disabled: true,
      });

      expect(await bodyOf(response)).toMatchObject({
        description: "Paused for the release",
        disabled: true,
      });
    });

    it("succeeds and writes nothing when it already has the value", async () => {
      seedEndpoints();

      const response = await patch("mine", { disabled: true });

      expect(response.status).toBe(200);
      expect(await bodyOf(response)).toMatchObject({
        disabled: true,
        disabled_reason: "failing",
      });
      expect(apiV2Prisma.webhookEndpoint.update).not.toHaveBeenCalled();
    });

    it("writes nothing when another field is refused", async () => {
      seedEndpoints();

      const response = await patch("legacy", {
        disabled: true,
        event_types: ["comment.created"],
      });

      expect(response.status).toBe(400);
      expect(apiV2Prisma.webhookEndpoint.update).not.toHaveBeenCalled();
    });

    it("refuses to enable a version 1 endpoint once API v1 is off with payload_version_ended", async () => {
      vi.stubEnv("API_V1_ENABLED", "false");
      const [, legacy] = seedEndpoints();
      if (legacy) {
        legacy.disabledAt = new Date("2026-12-05T09:00:00.000Z");
        legacy.disabledCause = "faster_fixes";
      }

      const response = await patch("legacy", {
        description: "Back",
        disabled: false,
      });

      expect(response.status).toBe(409);
      expect((await bodyOf(response)).code).toBe("payload_version_ended");
      expect(apiV2Prisma.webhookEndpoint.update).not.toHaveBeenCalled();
    });

    it("refuses a value that is not a boolean", async () => {
      seedEndpoints();

      const response = await patch("legacy", { disabled: "yes" });

      expect(response.status).toBe(400);
      expect((await bodyOf(response)).errors?.[0]?.pointer).toBe("#/disabled");
    });
  });

  describe("refusals", () => {
    it("answers an endpoint of another Organization with 404", async () => {
      seedEndpoints();

      expect((await patch("theirs", { description: "x" })).status).toBe(404);
      expect((await patch("missing", { description: "x" })).status).toBe(404);
    });

    it("refuses a Plan without webhooks with plan_feature_unavailable", async () => {
      seedEndpoints();
      onPlan(null);

      const response = await patch("mine", { description: "Dashboard" });

      expect(response.status).toBe(403);
      expect((await bodyOf(response)).code).toBe("plan_feature_unavailable");
    });

    it("refuses webhooks:read with insufficient_scope", async () => {
      seedEndpoints();
      seedToken(["webhooks:read"]);

      const response = await patch("mine", { description: "Dashboard" });

      expect(response.status).toBe(403);
      expect((await bodyOf(response)).code).toBe("insufficient_scope");
    });

    it("refuses a token restricted to some Projects", async () => {
      seedEndpoints();
      seedToken(["webhooks:write"], [PROJECT_ID]);

      const response = await patch("mine", { description: "Dashboard" });

      expect(response.status).toBe(403);
      expect((await bodyOf(response)).code).toBe(
        "full_project_coverage_required",
      );
    });
  });
});
