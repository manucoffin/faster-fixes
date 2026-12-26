import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SubscriptionPlanName } from "@/app/_domains/subscription";

import {
  apiV2Prisma,
  apiV2Request,
  fakeWebhookEndpointTable,
  fakeWebhookSigningSecretTable,
  onPlan,
  resetApiV2Doubles,
  seedApiTokenScopes,
  webhookEndpointRow,
  type WebhookSigningSecretRow,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", () => import("../api-v2-prisma-test-doubles"));

const { apiV2App } = await import("../app");

const ENCRYPTION_KEY = "ab".repeat(32);
const NOW = new Date("2026-12-16T10:00:00.000Z");
const IN_24_HOURS = "2026-12-17T10:00:00.000Z";

type ResponseBody = { code: string } & Record<string, unknown>;

function rotate(id: string, headers?: Record<string, string>) {
  return apiV2App.request(
    apiV2Request(`/webhook_endpoints/${id}/signing_secret/rotate`, {
      method: "POST",
      headers,
    }),
  );
}

async function bodyOf(response: Response) {
  return (await response.json()) as ResponseBody;
}

let secrets: WebhookSigningSecretRow[];

beforeEach(() => {
  resetApiV2Doubles();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.stubEnv("WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY", ENCRYPTION_KEY);
  onPlan(SubscriptionPlanName.Agency);
  seedApiTokenScopes(["webhooks:write"]);
  fakeWebhookEndpointTable([
    webhookEndpointRow("mine"),
    webhookEndpointRow("theirs", { organizationId: "organization_2" }),
  ]);
  secrets = [
    {
      id: "secret_first",
      endpointId: "mine",
      secretEncrypted: "stored",
      createdAt: new Date("2026-12-01T09:00:00.000Z"),
      expiresAt: null,
    },
  ];
  fakeWebhookSigningSecretTable(secrets);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("POST /api/v2/webhook_endpoints/{id}/signing_secret/rotate", () => {
  it("answers the new secret and opens a 24-hour overlap", async () => {
    const response = await rotate("mine");

    expect(response.status).toBe(200);
    const body = await bodyOf(response);
    expect(body).toEqual({
      signing_secret: expect.stringMatching(/^whsec_/),
      previous_expires_at: IN_24_HOURS,
    });
    expect(secrets).toEqual([
      expect.objectContaining({
        id: "secret_first",
        expiresAt: new Date(IN_24_HOURS),
      }),
      expect.objectContaining({ expiresAt: null }),
    ]);
    expect(secrets[1]?.secretEncrypted).not.toContain(body.signing_secret);
  });

  it("drops the oldest secret when rotating inside an open overlap", async () => {
    await rotate("mine");
    const second = await rotate("mine");

    expect(second.status).toBe(200);
    expect(secrets.map((secret) => secret.id)).not.toContain("secret_first");
    expect(secrets).toHaveLength(2);
  });

  it("rotates once for a replay with the same Idempotency-Key", async () => {
    const headers = { "Idempotency-Key": "rotate-after-leak" };

    const first = await rotate("mine", headers);
    const replay = await rotate("mine", headers);

    expect(replay.status).toBe(200);
    expect(replay.headers.get("Idempotent-Replayed")).toBe("true");
    expect(await replay.json()).toEqual(await first.json());
    expect(apiV2Prisma.webhookSigningSecret.create).toHaveBeenCalledTimes(1);
    expect(secrets).toHaveLength(2);
  });

  it("answers an endpoint of another Organization with 404", async () => {
    const response = await rotate("theirs");

    expect(response.status).toBe(404);
    expect(apiV2Prisma.webhookSigningSecret.create).not.toHaveBeenCalled();
  });
});
