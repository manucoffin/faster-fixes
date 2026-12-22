import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import { WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS } from "../_helpers/webhook-limits";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
  type StoredSigningSecret,
} from "./_in-memory-webhook-endpoint-store";
import type { StoredWebhookEndpoint } from "./_webhook-endpoint-store";
import { getWebhookEndpoint } from "./get-webhook-endpoint";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";

const NOW = new Date("2026-12-04T12:00:00Z");
const HOUR = 60 * 60 * 1000;

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
  // A User of two Organizations: `owner` in org_2, `member` in org_1.
  { organizationId: "org_2", userId: "both", role: "owner" },
  { organizationId: "org_1", userId: "both", role: "member" },
];

function secret(overrides: Partial<StoredSigningSecret>): StoredSigningSecret {
  return {
    id: "secret_current",
    endpointId: "endpoint_read",
    secretEncrypted: "ciphertext-of-whsec_value",
    createdAt: new Date(NOW.getTime() - 48 * HOUR),
    expiresAt: null,
    ...overrides,
  };
}

function read(
  userId: string,
  {
    endpoint = buildStoredWebhookEndpoint({ id: "endpoint_read" }),
    signingSecrets = [secret({})],
    endpointId = "endpoint_read",
    isConfigured = true,
    webhookOrganizations = ["org_1", "org_2"],
    isApiV1Enabled = true,
  }: {
    endpoint?: StoredWebhookEndpoint;
    signingSecrets?: StoredSigningSecret[];
    endpointId?: string;
    isConfigured?: boolean;
    webhookOrganizations?: string[];
    isApiV1Enabled?: boolean;
  } = {},
) {
  const { store } = inMemoryWebhookEndpointStore({
    members,
    endpoints: [endpoint],
    signingSecrets,
  });
  return getWebhookEndpoint(
    { endpointId, userId },
    {
      store,
      now: () => NOW,
      isConfigured,
      isApiV1Enabled,
      hasWebhooksFeature: async (organizationId) =>
        webhookOrganizations.includes(organizationId),
    },
  );
}

describe("getWebhookEndpoint", () => {
  it.each(["owner_1", "admin_1"])(
    "lets %s read the endpoint",
    async (userId) => {
      await expect(read(userId)).resolves.toMatchObject({
        id: "endpoint_read",
      });
    },
  );

  it("refuses a member of the endpoint's Organization", async () => {
    await expect(read("member_1")).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
  });

  it.each([
    ["a non-member", "stranger"],
    ["an owner of another Organization", "owner_2"],
  ])("answers %s as not found", async (_, userId) => {
    await expect(read(userId)).rejects.toThrow(
      new NotFoundError("Endpoint not found."),
    );
  });

  it("answers an unknown id as not found", async () => {
    await expect(read("owner_1", { endpointId: "missing" })).rejects.toThrow(
      new NotFoundError("Endpoint not found."),
    );
  });

  it("checks a User of two Organizations against the endpoint's own one", async () => {
    await expect(read("both")).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
  });

  it("returns what the header shows, and no secret value", async () => {
    const endpoint = buildStoredWebhookEndpoint({
      id: "endpoint_read",
      url: "https://hooks.example.com/ff",
      description: "Support desk",
      eventTypes: ["feedback.created"],
      coversAllProjects: false,
      projects: [{ id: "project_1", name: "Storefront" }],
      createdAt: new Date("2026-12-01T09:00:00Z"),
      updatedAt: new Date("2026-12-02T09:00:00Z"),
    });

    const result = await read("owner_1", { endpoint });

    expect(result).toEqual({
      id: "endpoint_read",
      url: "https://hooks.example.com/ff",
      description: "Support desk",
      eventTypes: ["feedback.created"],
      coverage: {
        kind: "projects",
        projects: [{ id: "project_1", name: "Storefront" }],
      },
      payloadVersion: 1,
      health: { kind: "active" },
      disabled: null,
      failingSince: null,
      createdAt: new Date("2026-12-01T09:00:00Z"),
      updatedAt: new Date("2026-12-02T09:00:00Z"),
      canBeEnabled: true,
      signingSecret: { previousExpiresAt: null },
      isConfigured: true,
      hasWebhooksFeature: true,
    });
    expect(JSON.stringify(result)).not.toMatch(/whsec_|ciphertext/);
  });

  it("reads an emptied chosen list as covering nothing", async () => {
    const result = await read("owner_1", {
      endpoint: buildStoredWebhookEndpoint({
        id: "endpoint_read",
        coversAllProjects: false,
        projects: [],
      }),
    });

    expect(result.coverage).toEqual({ kind: "none" });
  });

  it("says who disabled the endpoint, and when", async () => {
    const disabledAt = new Date("2026-12-01T09:00:00Z");
    const result = await read("owner_1", {
      endpoint: buildStoredWebhookEndpoint({
        id: "endpoint_read",
        disabledAt,
        disabledCause: "member",
        disabledBy: { id: "admin_1", name: "Ada" },
      }),
    });

    expect(result.health).toEqual({ kind: "disabled" });
    expect(result.disabled).toEqual({
      at: disabledAt,
      cause: "member",
      reason: "member",
      byUserName: "Ada",
      byTokenName: null,
    });
  });

  it("reads a version 1 endpoint Faster Fixes disabled as ended while v1 is off, and not enableable", async () => {
    const endpoint = buildStoredWebhookEndpoint({
      id: "endpoint_read",
      payloadVersion: 1,
      disabledAt: NOW,
      disabledCause: "faster_fixes",
    });

    const off = await read("owner_1", { endpoint, isApiV1Enabled: false });
    expect(off.disabled).toMatchObject({ reason: "payload_version_ended" });
    expect(off.canBeEnabled).toBe(false);

    const on = await read("owner_1", { endpoint, isApiV1Enabled: true });
    expect(on.disabled).toMatchObject({ reason: "failures" });
    expect(on.canBeEnabled).toBe(true);
  });

  it("keeps the failures reason for a version 2 endpoint while v1 is off", async () => {
    const result = await read("owner_1", {
      endpoint: buildStoredWebhookEndpoint({
        id: "endpoint_read",
        payloadVersion: 2,
        disabledAt: NOW,
        disabledCause: "faster_fixes",
      }),
      isApiV1Enabled: false,
    });

    expect(result.disabled).toMatchObject({ reason: "failures" });
    expect(result.canBeEnabled).toBe(true);
  });

  it("reads a Faster Fixes cause, with no User", async () => {
    const result = await read("owner_1", {
      endpoint: buildStoredWebhookEndpoint({
        id: "endpoint_read",
        disabledAt: NOW,
        disabledCause: "faster_fixes",
      }),
    });

    expect(result.disabled).toMatchObject({
      cause: "faster_fixes",
      byUserName: null,
      byTokenName: null,
    });
  });

  it("reads an endpoint whose Attempts are failing, with its Disabled date", async () => {
    const failingSince = new Date(NOW.getTime() - 30 * HOUR);
    const result = await read("owner_1", {
      endpoint: buildStoredWebhookEndpoint({
        id: "endpoint_read",
        failingSince,
      }),
    });

    expect(result.health).toEqual({
      kind: "failing",
      since: failingSince,
      disablesAt: new Date(
        failingSince.getTime() + WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS,
      ),
      disablesAtNextFailure: false,
    });
    expect(result.disabled).toBeNull();
  });

  it("says the next failed Attempt disables it once the date has passed", async () => {
    const result = await read("owner_1", {
      endpoint: buildStoredWebhookEndpoint({
        id: "endpoint_read",
        failingSince: new Date(
          NOW.getTime() - WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS - HOUR,
        ),
      }),
    });

    expect(result.health).toMatchObject({
      kind: "failing",
      disablesAtNextFailure: true,
    });
  });

  it("reads a Disabled endpoint with a streak as Disabled, never Failing", async () => {
    const result = await read("owner_1", {
      endpoint: buildStoredWebhookEndpoint({
        id: "endpoint_read",
        disabledAt: NOW,
        disabledCause: "faster_fixes",
        failingSince: new Date(NOW.getTime() - 6 * 24 * HOUR),
      }),
    });

    expect(result.health).toEqual({ kind: "disabled" });
  });

  it("reports an open overlap and when the previous secret expires", async () => {
    const expiresAt = new Date(NOW.getTime() + 3 * HOUR);
    const result = await read("owner_1", {
      signingSecrets: [
        secret({ id: "secret_previous", expiresAt }),
        secret({ id: "secret_new", createdAt: NOW }),
      ],
    });

    expect(result.signingSecret).toEqual({ previousExpiresAt: expiresAt });
  });

  it("ignores a previous secret past its expiry", async () => {
    const result = await read("owner_1", {
      signingSecrets: [
        secret({
          id: "secret_previous",
          expiresAt: new Date(NOW.getTime() - HOUR),
        }),
        secret({ id: "secret_new", createdAt: NOW }),
      ],
    });

    expect(result.signingSecret).toEqual({ previousExpiresAt: null });
  });

  it("reads on a Plan without webhooks, and says so", async () => {
    const result = await read("owner_1", { webhookOrganizations: [] });

    expect(result.hasWebhooksFeature).toBe(false);
  });

  it("answers for the endpoint's own Organization's Plan", async () => {
    const result = await read("owner_1", { webhookOrganizations: ["org_2"] });

    expect(result.hasWebhooksFeature).toBe(false);
  });

  it("reads while the key is missing, and says so", async () => {
    const result = await read("owner_1", { isConfigured: false });

    expect(result.isConfigured).toBe(false);
  });
});

describe("getWebhookEndpoint for an API token", () => {
  function readAsToken(
    apiToken: { organizationId: string; coversEveryProject: boolean },
    endpoint = buildStoredWebhookEndpoint({ id: "endpoint_read" }),
  ) {
    const { store } = inMemoryWebhookEndpointStore({
      members,
      endpoints: [endpoint],
    });
    return getWebhookEndpoint(
      {
        endpointId: "endpoint_read",
        apiToken: { id: "token_1", name: "Release bot", ...apiToken },
      },
      {
        store,
        now: () => NOW,
        isConfigured: true,
        isApiV1Enabled: true,
        hasWebhooksFeature: async () => true,
      },
    );
  }

  it("lets a token of its Organization covering every Project read it", async () => {
    const updatedAt = new Date("2026-12-03T08:00:00Z");

    await expect(
      readAsToken(
        { organizationId: "org_1", coversEveryProject: true },
        buildStoredWebhookEndpoint({ id: "endpoint_read", updatedAt }),
      ),
    ).resolves.toMatchObject({ id: "endpoint_read", updatedAt });
  });

  it("reads an endpoint of another Organization as not found", async () => {
    await expect(
      readAsToken({ organizationId: "org_2", coversEveryProject: true }),
    ).rejects.toThrow(new NotFoundError("Endpoint not found."));
  });

  it("refuses a token restricted to some Projects", async () => {
    await expect(
      readAsToken({ organizationId: "org_1", coversEveryProject: false }),
    ).rejects.toBeInstanceOf(WebhooksCoverageRequiredError);
  });
});
