import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { encryptWithKey } from "@/utils/crypto/aes-gcm";

import {
  apiTokenRow,
  apiV2Request,
  fakeWebhookEndpointTable,
  fakeWebhookSigningSecretTable,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  webhookEndpointRow,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

const ENCRYPTION_KEY = "ab".repeat(32);
const encrypt = (plain: string) =>
  encryptWithKey(plain, Buffer.from(ENCRYPTION_KEY, "hex"));

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

function read(id: string) {
  return apiV2App.request(
    apiV2Request(`/webhook_endpoints/${id}/signing_secret`),
  );
}

async function codeOf(response: Response) {
  return ((await response.json()) as { code: string }).code;
}

const NOW = new Date("2026-12-16T10:00:00.000Z");
const PREVIOUS_EXPIRES_AT = new Date("2026-12-17T08:00:00.000Z");

function secretsOf(endpointId: string, previousExpiresAt: Date | null) {
  return [
    ...(previousExpiresAt
      ? [
          {
            id: `${endpointId}_previous`,
            endpointId,
            secretEncrypted: encrypt("whsec_previous"),
            createdAt: new Date("2026-12-01T09:00:00.000Z"),
            expiresAt: previousExpiresAt,
          },
        ]
      : []),
    {
      id: `${endpointId}_current`,
      endpointId,
      secretEncrypted: encrypt(`whsec_current_${endpointId}`),
      createdAt: new Date("2026-12-16T08:00:00.000Z"),
      expiresAt: null,
    },
  ];
}

beforeEach(() => {
  resetApiV2Doubles();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", ENCRYPTION_KEY);
  seedToken(["webhooks:write"]);
  fakeWebhookEndpointTable([
    webhookEndpointRow("mine"),
    webhookEndpointRow("theirs", { organizationId: "organization_2" }),
  ]);
  fakeWebhookSigningSecretTable([
    ...secretsOf("mine", PREVIOUS_EXPIRES_AT),
    ...secretsOf("theirs", null),
  ]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("GET /api/v2/webhook_endpoints/{id}/signing_secret", () => {
  it("answers the current secret and when the previous one expires, never the previous value", async () => {
    const response = await read("mine");

    expect(response.status).toBe(200);
    const body = await response.text();
    expect(JSON.parse(body)).toEqual({
      signing_secret: "whsec_current_mine",
      previous_expires_at: "2026-12-17T08:00:00.000Z",
    });
    expect(body).not.toContain("whsec_previous");
  });

  it("reads previous_expires_at as null outside an overlap", async () => {
    fakeWebhookSigningSecretTable(secretsOf("mine", null));

    expect(await (await read("mine")).json()).toEqual({
      signing_secret: "whsec_current_mine",
      previous_expires_at: null,
    });
  });

  it("works on a Plan without webhooks", async () => {
    // No subscription: the free Plan, which has no webhooks.
    expect((await read("mine")).status).toBe(200);
  });

  it("answers 503 webhooks_not_configured while the encryption key is missing", async () => {
    vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", "");

    const response = await read("mine");

    expect(response.status).toBe(503);
    expect(await codeOf(response)).toBe("webhooks_not_configured");
  });

  it("answers an endpoint of another Organization with 404", async () => {
    const response = await read("theirs");

    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain("whsec_");
  });

  it("refuses webhooks:read with insufficient_scope", async () => {
    seedToken(["webhooks:read"]);

    const response = await read("mine");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("insufficient_scope");
  });

  it("refuses a token restricted to some Projects", async () => {
    seedToken(["webhooks:write"], [PROJECT_ID]);

    const response = await read("mine");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("full_project_coverage_required");
  });
});
