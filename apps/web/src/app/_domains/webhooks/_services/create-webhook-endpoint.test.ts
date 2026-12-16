import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { WEBHOOK_ENDPOINT_CEILING } from "../_helpers/webhook-limits";
import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";
import type { WebhookEventType } from "../_types/webhook-event-type";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import type { StoredWebhookEndpoint } from "./_webhook-endpoint-store";
import { createWebhookEndpoint } from "./create-webhook-endpoint";
import type { CreateWebhookEndpointInput } from "./create-webhook-endpoint.schema";
import { listWebhookEndpoints } from "./list-webhook-endpoints";
import { WebhookEndpointUrlRefusedError } from "../_helpers/webhook-endpoint-url-refused-error";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";
import type { WebhookManager } from "../_types/webhook-manager";
import {
  WebhookEndpointLimitReachedError,
  WebhookEventTypeRefusedError,
  WebhookProjectNotFoundError,
  WebhooksFeatureUnavailableError,
  WebhooksNotConfiguredError,
} from "../_helpers/webhook-refusal-errors";

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];

const projects = [
  { id: "project_1", organizationId: "org_1", name: "Storefront" },
  { id: "project_2", organizationId: "org_1", name: "Admin" },
  { id: "project_other", organizationId: "org_2", name: "Elsewhere" },
];

const NOW = new Date(Date.UTC(2026, 11, 4, 12));

// Reversible and visibly not the plain value, so a test can tell both apart.
const cipher = {
  encrypt: (plain: string) => `encrypted:${plain}`,
  decrypt: (payload: string) => payload.replace(/^encrypted:/, ""),
};

const validInput: CreateWebhookEndpointInput = {
  organizationId: "org_1",
  url: "https://hooks.example.com/ff",
  description: "",
  eventTypes: ["feedback.created"],
  coversAllProjects: true,
  projectIds: [],
};

function setup({
  endpoints = [] as StoredWebhookEndpoint[],
  hasFeature = true,
  isConfigured = true,
  isCloud = true,
  refusal = null as WebhookEndpointUrlRefusal | null,
} = {}) {
  const memory = inMemoryWebhookEndpointStore({ members, projects, endpoints });
  const getUrlRefusal = vi.fn(() => Promise.resolve(refusal));
  const dependencies = {
    store: memory.store,
    now: () => NOW,
    hasWebhooksFeature: () => Promise.resolve(hasFeature),
    getUrlRefusal,
    cipher,
    isConfigured,
    isCloud,
  };
  const create = (
    userId = "owner_1",
    input: Partial<CreateWebhookEndpointInput> = {},
  ) => createWebhookEndpoint({ ...validInput, ...input, userId }, dependencies);
  const createAs = (
    manager: WebhookManager,
    input: Partial<CreateWebhookEndpointInput> = {},
  ) =>
    createWebhookEndpoint(
      { ...validInput, ...input, ...manager },
      dependencies,
    );
  return { ...memory, getUrlRefusal, create, createAs, dependencies };
}

describe("createWebhookEndpoint", () => {
  it.each(["owner_1", "admin_1"])(
    "lets %s register an endpoint",
    async (userId) => {
      const { create, endpoints } = setup();

      const result = await create(userId);

      expect(result.endpoint.url).toBe("https://hooks.example.com/ff");
      expect(endpoints).toHaveLength(1);
    },
  );

  it.each([
    ["a member", "member_1"],
    ["a non-member", "stranger"],
    ["an owner of another Organization", "owner_2"],
  ])("refuses %s", async (_, userId) => {
    const { create, endpoints } = setup();

    await expect(create(userId)).rejects.toThrow(ForbiddenError);
    expect(endpoints).toHaveLength(0);
  });

  describe("API token", () => {
    const token = (organizationId: string, coversEveryProject = true) => ({
      apiToken: {
        id: "token_1",
        name: "Release bot",
        organizationId,
        coversEveryProject,
      },
    });

    it("lets a token of the Organization covering every Project register an endpoint in version 2", async () => {
      const { createAs, endpoints } = setup();

      const result = await createAs(token("org_1"));

      expect(result.endpoint).toMatchObject({
        url: "https://hooks.example.com/ff",
        payloadVersion: 2,
        disabled: null,
      });
      expect(result.signingSecret).toMatch(/^whsec_/);
      expect(endpoints).toHaveLength(1);
    });

    it("refuses a token restricted to some Projects", async () => {
      const { createAs, endpoints } = setup();

      await expect(createAs(token("org_1", false))).rejects.toThrow(
        WebhooksCoverageRequiredError,
      );
      expect(endpoints).toHaveLength(0);
    });

    it("refuses a token of another Organization", async () => {
      const { createAs, endpoints } = setup();

      await expect(createAs(token("org_2"))).rejects.toThrow(ForbiddenError);
      expect(endpoints).toHaveLength(0);
    });

    it("applies the same Plan rule as for a Member", async () => {
      const { createAs } = setup({ hasFeature: false });

      await expect(createAs(token("org_1"))).rejects.toThrow(
        WebhooksFeatureUnavailableError,
      );
    });
  });

  it("stores the endpoint as given, with its creation time", async () => {
    const { create, endpoints } = setup();

    await create("owner_1", {
      description: "Support desk",
      eventTypes: ["feedback.created", "feedback.status_changed"],
      coversAllProjects: false,
      projectIds: ["project_1", "project_2"],
    });

    expect(endpoints[0]).toMatchObject({
      organizationId: "org_1",
      url: "https://hooks.example.com/ff",
      description: "Support desk",
      eventTypes: ["feedback.created", "feedback.status_changed"],
      coversAllProjects: false,
      projects: [
        { id: "project_2", name: "Admin" },
        { id: "project_1", name: "Storefront" },
      ],
      disabledAt: null,
      createdAt: NOW,
    });
  });

  it("stores the endpoint in Payload version 2", async () => {
    const { create, endpoints } = setup();

    await create();

    expect(endpoints[0]?.payloadVersion).toBe(2);
  });

  it("refuses a type outside the catalogue of version 2, storing nothing", async () => {
    const { create, endpoints } = setup();

    await expect(
      create("owner_1", {
        eventTypes: ["feedback.created", "unknown.type" as WebhookEventType],
      }),
    ).rejects.toThrow(
      new WebhookEventTypeRefusedError(
        1,
        "A version 2 endpoint does not receive unknown.type.",
      ),
    );
    expect(endpoints).toHaveLength(0);
  });

  it("stores an empty description as none", async () => {
    const { create, endpoints } = setup();

    await create();

    expect(endpoints[0]?.description).toBeNull();
  });

  it("ignores a chosen list when it covers every Project", async () => {
    const { create, endpoints } = setup();

    await create("owner_1", {
      coversAllProjects: true,
      projectIds: ["project_1"],
    });

    expect(endpoints[0]).toMatchObject({
      coversAllProjects: true,
      projects: [],
    });
  });

  describe("Signing secret", () => {
    it("stores a first secret encrypted and returns its plain value once", async () => {
      const { create, signingSecrets } = setup();

      const result = await create();

      expect(result.signingSecret).toMatch(/^whsec_/);
      expect(signingSecrets).toEqual([
        {
          id: expect.any(String),
          endpointId: result.endpoint.id,
          secretEncrypted: `encrypted:${result.signingSecret}`,
          createdAt: NOW,
          expiresAt: null,
        },
      ]);
    });

    it("is never returned by the list afterwards", async () => {
      const { create, store } = setup();

      const { signingSecret } = await create();
      const list = await listWebhookEndpoints(
        { organizationId: "org_1", userId: "owner_1" },
        { store, isCloud: true, isConfigured: true },
      );

      expect(list.endpoints).toHaveLength(1);
      expect(JSON.stringify(list)).not.toContain(signingSecret);
    });
  });

  it("refuses a Plan without webhooks", async () => {
    const { create, endpoints } = setup({ hasFeature: false });

    const error = await create().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(WebhooksFeatureUnavailableError);
    expect(error).toMatchObject({
      code: "FORBIDDEN",
      message: "Webhooks are available on Pro and Agency.",
    });
    expect(endpoints).toHaveLength(0);
  });

  it("refuses while the encryption key is missing", async () => {
    const { create, endpoints } = setup({ isConfigured: false });

    await expect(create()).rejects.toThrow(PreconditionFailedError);
    await expect(create()).rejects.toThrow(WebhooksNotConfiguredError);
    expect(endpoints).toHaveLength(0);
  });

  describe("ceiling", () => {
    const existing = (count: number, overrides = {}) =>
      Array.from({ length: count }, () =>
        buildStoredWebhookEndpoint(overrides),
      );

    it("accepts the twentieth endpoint on the cloud", async () => {
      const { create, endpoints } = setup({
        endpoints: existing(WEBHOOK_ENDPOINT_CEILING - 1),
      });

      await create();

      expect(endpoints).toHaveLength(WEBHOOK_ENDPOINT_CEILING);
    });

    it("refuses the twenty-first on the cloud, counting Disabled ones", async () => {
      const { create } = setup({
        endpoints: [
          ...existing(WEBHOOK_ENDPOINT_CEILING - 1),
          buildStoredWebhookEndpoint({ disabledAt: NOW }),
        ],
      });

      const error = await create().catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(WebhookEndpointLimitReachedError);
      expect(error).toBeInstanceOf(ConflictError);
      expect(error).toMatchObject({
        resource: "webhook_endpoints",
        limit: WEBHOOK_ENDPOINT_CEILING,
        current: WEBHOOK_ENDPOINT_CEILING,
      });
    });

    it("counts only the Organization's own endpoints", async () => {
      const { create } = setup({
        endpoints: existing(WEBHOOK_ENDPOINT_CEILING, {
          organizationId: "org_2",
        }),
      });

      await expect(create()).resolves.toBeDefined();
    });

    it("has no ceiling on a self-hosted instance", async () => {
      const { create, endpoints } = setup({
        endpoints: existing(WEBHOOK_ENDPOINT_CEILING + 3),
        isCloud: false,
      });

      await create();

      expect(endpoints).toHaveLength(WEBHOOK_ENDPOINT_CEILING + 4);
    });
  });

  describe("coverage", () => {
    it("refuses a Project of another Organization", async () => {
      const { create, endpoints } = setup();

      await expect(
        create("owner_1", {
          coversAllProjects: false,
          projectIds: ["project_1", "project_other"],
        }),
      ).rejects.toThrow(NotFoundError);
      expect(endpoints).toHaveLength(0);
    });

    it("names the first refused Project by its place in the list given", async () => {
      const { create } = setup();

      const error = await create("owner_1", {
        coversAllProjects: false,
        projectIds: ["project_1", "project_1", "project_gone"],
      }).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(WebhookProjectNotFoundError);
      expect(error).toMatchObject({ index: 2, message: "Project not found." });
    });

    it("refuses a Project that does not exist", async () => {
      const { create } = setup();

      await expect(
        create("owner_1", {
          coversAllProjects: false,
          projectIds: ["project_gone"],
        }),
      ).rejects.toThrow(NotFoundError);
    });

    it("stores a Project chosen twice once", async () => {
      const { create, endpoints } = setup();

      await create("owner_1", {
        coversAllProjects: false,
        projectIds: ["project_1", "project_1"],
      });

      expect(endpoints[0]?.projects).toEqual([
        { id: "project_1", name: "Storefront" },
      ]);
    });
  });

  describe("URL check", () => {
    it("checks the URL given", async () => {
      const { create, getUrlRefusal } = setup();

      await create();

      expect(getUrlRefusal).toHaveBeenCalledWith(
        "https://hooks.example.com/ff",
      );
    });

    it.each([
      ["invalid", "Enter a valid URL."],
      ["httpsRequired", "Use an HTTPS URL."],
      [
        "credentials",
        "Remove the username and password from the URL. Requests are signed instead.",
      ],
      [
        "privateAddress",
        "This URL points to a private or reserved address. Use a publicly reachable URL.",
      ],
    ] as const)(
      "refuses a %s URL with its typed reason and sentence",
      async (reason, message) => {
        const { create, endpoints } = setup({ refusal: reason });

        const error = await create().catch((caught: unknown) => caught);

        expect(error).toBeInstanceOf(WebhookEndpointUrlRefusedError);
        expect(error).toMatchObject({ reason, message, code: "BAD_REQUEST" });
        expect(endpoints).toHaveLength(0);
      },
    );

    it("names WEBHOOK_ALLOWED_IP_RANGES for a private address on self-hosted", async () => {
      const { create } = setup({ refusal: "privateAddress", isCloud: false });

      await expect(create()).rejects.toThrow(/WEBHOOK_ALLOWED_IP_RANGES/);
    });

    it("is not reached when an earlier check refuses", async () => {
      const { create, getUrlRefusal } = setup({ hasFeature: false });

      await expect(create()).rejects.toThrow(ForbiddenError);
      expect(getUrlRefusal).not.toHaveBeenCalled();
    });
  });
});
