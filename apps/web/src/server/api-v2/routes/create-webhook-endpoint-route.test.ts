import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SubscriptionPlanName } from "@/app/_domains/subscription";

import {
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
vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(async () => [{ address: "93.184.216.34", family: 4 }]),
}));

const { apiV2App } = await import("../app");

const ENCRYPTION_KEY = "ab".repeat(32);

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

const validBody = {
  url: "https://hooks.example.com/ff",
  event_types: ["feedback.created", "comment.created"],
  projects: null,
};

function post(body: unknown, headers?: Record<string, string>) {
  return apiV2App.request(
    apiV2Request("/webhook_endpoints", { method: "POST", body, headers }),
  );
}

async function bodyOf(response: Response) {
  return (await response.json()) as ResponseBody;
}

function existing(count: number) {
  return Array.from({ length: count }, (_, index) =>
    webhookEndpointRow(`endpoint_${index}`),
  );
}

beforeEach(() => {
  resetApiV2Doubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", ENCRYPTION_KEY);
  onPlan(SubscriptionPlanName.Agency);
  seedToken(["webhooks:write"]);
  apiV2Prisma.project.findMany.mockImplementation(
    async ({ where }: { where: { id: { in: string[] } } }) =>
      where.id.in
        .filter((id) => id === PROJECT_ID || id === OTHER_PROJECT_ID)
        .map((id) => ({ id })),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/v2/webhook_endpoints", () => {
  it("registers a version 2 endpoint and answers 201 with a Location and the Signing secret", async () => {
    const response = await post({
      ...validBody,
      description: "  Release tracker ",
    });

    expect(response.status).toBe(201);
    expect(response.headers.get("Location")).toBe(
      "/api/v2/webhook_endpoints/endpoint_new_1",
    );
    const body = await bodyOf(response);
    expect(body).toEqual({
      id: "endpoint_new_1",
      url: "https://hooks.example.com/ff",
      description: "Release tracker",
      event_types: ["feedback.created", "comment.created"],
      projects: null,
      payload_version: 2,
      disabled: false,
      disabled_reason: null,
      disabled_at: null,
      failing_since: null,
      created_at: expect.any(String),
      updated_at: expect.any(String),
      signing_secret: expect.stringMatching(/^whsec_/),
    });
  });

  it("stores the secret encrypted and records no Member as creator", async () => {
    const body = await bodyOf(await post(validBody));

    const [{ data }] = apiV2Prisma.webhookEndpoint.create.mock.calls.at(-1) as [
      {
        data: {
          createdById: string | null;
          signingSecrets: { create: { secretEncrypted: string } };
        };
      },
    ];
    expect(data.createdById).toBeNull();
    expect(data.signingSecrets.create.secretEncrypted).not.toContain(
      body.signing_secret as string,
    );
  });

  it("covers the chosen Projects", async () => {
    const response = await post({
      ...validBody,
      projects: [PROJECT_ID, OTHER_PROJECT_ID],
    });

    expect(response.status).toBe(201);
    expect((await bodyOf(response)).projects).toEqual([
      PROJECT_ID,
      OTHER_PROJECT_ID,
    ]);
  });

  describe("body", () => {
    it.each([
      ["url", "#/url"],
      ["event_types", "#/event_types"],
      ["projects", "#/projects"],
    ])("requires %s", async (field, pointer) => {
      const { [field as keyof typeof validBody]: _, ...rest } = validBody;

      const response = await post(rest);

      expect(response.status).toBe(400);
      expect((await bodyOf(response)).errors).toContainEqual(
        expect.objectContaining({ pointer, code: "required" }),
      );
    });

    it("refuses an empty projects list", async () => {
      const response = await post({ ...validBody, projects: [] });

      expect(response.status).toBe(400);
      expect((await bodyOf(response)).errors?.[0]?.pointer).toBe("#/projects");
    });

    it.each([
      ["a read-only field", { payload_version: 1 }, "#/payload_version"],
      ["an unknown field", { secret: "x" }, "#/secret"],
    ])("refuses %s", async (_, extra, pointer) => {
      const response = await post({ ...validBody, ...extra });

      expect(response.status).toBe(400);
      expect((await bodyOf(response)).errors).toEqual([
        expect.objectContaining({ pointer, code: "unknown_field" }),
      ]);
    });

    it("refuses an unknown event type and one given twice", async () => {
      const unknown = await post({ ...validBody, event_types: ["nope"] });
      const twice = await post({
        ...validBody,
        event_types: ["feedback.created", "feedback.created"],
      });

      expect(unknown.status).toBe(400);
      expect(twice.status).toBe(400);
      expect((await bodyOf(twice)).errors?.[0]?.code).toBe("duplicate_value");
    });
  });

  describe("refusals", () => {
    it.each([
      ["not-a-url", "invalid_url"],
      ["http://hooks.example.com/ff", "https_required"],
      ["https://user:pass@hooks.example.com/ff", "url_credentials_refused"],
      ["https://10.0.0.1/ff", "private_address"],
    ])("refuses %s on #/url with %s", async (url, code) => {
      const response = await post({ ...validBody, url });

      expect(response.status).toBe(400);
      const body = await bodyOf(response);
      expect(body.code).toBe("validation_failed");
      expect(body.errors).toEqual([
        expect.objectContaining({ pointer: "#/url", code }),
      ]);
      expect(apiV2Prisma.webhookEndpoint.create).not.toHaveBeenCalled();
    });

    it("points at the item of projects that is no Project of the Organization", async () => {
      const response = await post({
        ...validBody,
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

    it("refuses a Plan without webhooks with plan_feature_unavailable", async () => {
      onPlan(null);

      const response = await post(validBody);

      expect(response.status).toBe(403);
      expect((await bodyOf(response)).code).toBe("plan_feature_unavailable");
    });

    it("refuses a twenty-first endpoint on the cloud with limit_reached", async () => {
      fakeWebhookEndpointTable(existing(20));

      const response = await post(validBody);

      expect(response.status).toBe(403);
      expect(await bodyOf(response)).toMatchObject({
        code: "limit_reached",
        resource: "webhook_endpoints",
        limit: 20,
        current: 20,
      });
    });

    it("has no ceiling on a self-hosted instance", async () => {
      vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
      fakeWebhookEndpointTable(existing(20));

      const response = await post(validBody);

      expect(response.status).toBe(201);
    });

    it("answers 503 webhooks_not_configured while the encryption key is missing", async () => {
      vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "");

      const response = await post(validBody);

      expect(response.status).toBe(503);
      expect((await bodyOf(response)).code).toBe("webhooks_not_configured");
    });

    it("refuses a token holding only webhooks:read", async () => {
      seedToken(["webhooks:read"]);

      const response = await post(validBody);

      expect(response.status).toBe(403);
      expect((await bodyOf(response)).code).toBe("insufficient_scope");
    });

    it("refuses a token restricted to some Projects", async () => {
      seedToken(["webhooks:write"], [PROJECT_ID]);

      const response = await post(validBody);

      expect(response.status).toBe(403);
      expect((await bodyOf(response)).code).toBe(
        "full_project_coverage_required",
      );
    });
  });

  it("replays the first answer for the same Idempotency-Key and registers once", async () => {
    const headers = { "Idempotency-Key": "provision-receiver" };

    const first = await post(validBody, headers);
    const replay = await post(validBody, headers);

    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotent-Replayed")).toBe("true");
    expect(await replay.json()).toEqual(await first.json());
    expect(apiV2Prisma.webhookEndpoint.create).toHaveBeenCalledTimes(1);
  });
});
