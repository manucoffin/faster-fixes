import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";
import { WEBHOOK_ENDPOINT_CEILING } from "../_helpers/webhook-limits";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
  type StoredSigningSecret,
} from "./_in-memory-webhook-endpoint-store";
import { createWebhookEndpoint } from "./create-webhook-endpoint";
import { deleteWebhookEndpoint } from "./delete-webhook-endpoint";

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];

const NOW = new Date(Date.UTC(2026, 11, 4, 12));

function secret(
  id: string,
  endpointId: string,
  expiresAt: Date | null = null,
): StoredSigningSecret {
  return {
    id,
    endpointId,
    secretEncrypted: `encrypted:${id}`,
    createdAt: NOW,
    expiresAt,
  };
}

function setup() {
  return inMemoryWebhookEndpointStore({
    members,
    projects: [{ id: "project_1", organizationId: "org_1", name: "Shop" }],
    endpoints: [
      buildStoredWebhookEndpoint({
        id: "endpoint_doomed",
        coversAllProjects: false,
        projects: [{ id: "project_1", name: "Shop" }],
      }),
      buildStoredWebhookEndpoint({ id: "endpoint_kept" }),
    ],
    signingSecrets: [
      secret("secret_current", "endpoint_doomed"),
      secret("secret_previous", "endpoint_doomed", new Date(NOW.getTime() + 1)),
      secret("secret_kept", "endpoint_kept"),
    ],
  });
}

describe("deleteWebhookEndpoint", () => {
  it.each(["owner_1", "admin_1"])(
    "lets %s delete the endpoint with its Signing secrets",
    async (userId) => {
      const { store, endpoints, signingSecrets } = setup();

      await expect(
        deleteWebhookEndpoint(
          { endpointId: "endpoint_doomed", userId },
          { store },
        ),
      ).resolves.toEqual({ id: "endpoint_doomed" });

      expect(endpoints.map((endpoint) => endpoint.id)).toEqual([
        "endpoint_kept",
      ]);
      expect(signingSecrets.map((s) => s.id)).toEqual(["secret_kept"]);
      await expect(store.findEndpoint("endpoint_doomed")).resolves.toBeNull();
    },
  );

  it("refuses a member of the endpoint's Organization and keeps it", async () => {
    const { store, endpoints } = setup();

    await expect(
      deleteWebhookEndpoint(
        { endpointId: "endpoint_doomed", userId: "member_1" },
        { store },
      ),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
    expect(endpoints).toHaveLength(2);
  });

  it.each([
    ["a non-member", "stranger", "endpoint_doomed"],
    ["an owner of another Organization", "owner_2", "endpoint_doomed"],
    ["an unknown id", "owner_1", "endpoint_missing"],
  ])("answers %s as not found", async (_, userId, endpointId) => {
    const { store, endpoints } = setup();

    await expect(
      deleteWebhookEndpoint({ endpointId, userId }, { store }),
    ).rejects.toThrow(new NotFoundError("Endpoint not found."));
    expect(endpoints).toHaveLength(2);
  });

  it("lets a token of the Organization covering every Project delete it", async () => {
    const { store, endpoints } = setup();

    await deleteWebhookEndpoint(
      {
        endpointId: "endpoint_doomed",
        apiToken: {
          id: "token_1",
          name: "Release bot",
          organizationId: "org_1",
          coversEveryProject: true,
        },
      },
      { store },
    );

    expect(endpoints.map((endpoint) => endpoint.id)).toEqual(["endpoint_kept"]);
  });

  it("refuses a token restricted to some Projects and keeps the endpoint", async () => {
    const { store, endpoints } = setup();

    await expect(
      deleteWebhookEndpoint(
        {
          endpointId: "endpoint_doomed",
          apiToken: {
            id: "token_1",
            name: "Release bot",
            organizationId: "org_1",
            coversEveryProject: false,
          },
        },
        { store },
      ),
    ).rejects.toBeInstanceOf(WebhooksCoverageRequiredError);
    expect(endpoints).toHaveLength(2);
  });

  it("answers a token of another Organization as not found", async () => {
    const { store, endpoints } = setup();

    await expect(
      deleteWebhookEndpoint(
        {
          endpointId: "endpoint_doomed",
          apiToken: {
            id: "token_1",
            name: "Release bot",
            organizationId: "org_2",
            coversEveryProject: true,
          },
        },
        { store },
      ),
    ).rejects.toThrow(new NotFoundError("Endpoint not found."));
    expect(endpoints).toHaveLength(2);
  });

  it("frees a place under the ceiling", async () => {
    const full = Array.from({ length: WEBHOOK_ENDPOINT_CEILING }, (_, index) =>
      buildStoredWebhookEndpoint({
        id: `endpoint_${index}`,
        // Disabled endpoints count toward the ceiling.
        disabledAt: index === 0 ? NOW : null,
      }),
    );
    const { store } = inMemoryWebhookEndpointStore({
      members,
      endpoints: full,
    });
    const create = () =>
      createWebhookEndpoint(
        {
          organizationId: "org_1",
          url: "https://hooks.example.com/ff",
          description: "",
          eventTypes: ["feedback.created"],
          coversAllProjects: true,
          projectIds: [],
          userId: "owner_1",
        },
        {
          store,
          now: () => NOW,
          hasWebhooksFeature: () => Promise.resolve(true),
          getUrlRefusal: () => Promise.resolve(null),
          cipher: { encrypt: (plain) => plain, decrypt: (value) => value },
          isConfigured: true,
          isCloud: true,
        },
      );

    await expect(create()).rejects.toThrow(ConflictError);

    await deleteWebhookEndpoint(
      { endpointId: "endpoint_0", userId: "owner_1" },
      { store },
    );

    await expect(create()).resolves.toMatchObject({
      endpoint: { url: "https://hooks.example.com/ff" },
    });
  });
});
