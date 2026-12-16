import { ForbiddenError } from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import {
  WEBHOOK_ENDPOINT_CEILING,
  WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS,
} from "../_helpers/webhook-limits";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import type { StoredWebhookEndpoint } from "./_webhook-endpoint-store";
import { listWebhookEndpoints } from "./list-webhook-endpoints";

const NOW = new Date("2026-12-04T12:00:00Z");

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];

function list(
  userId: string,
  endpoints: StoredWebhookEndpoint[] = [],
  { isCloud = true, isConfigured = true, hasWebhooksFeature = true } = {},
) {
  const { store } = inMemoryWebhookEndpointStore({ members, endpoints });
  return listWebhookEndpoints(
    { organizationId: "org_1", userId },
    {
      store,
      now: () => NOW,
      isCloud,
      isConfigured,
      hasWebhooksFeature: async () => hasWebhooksFeature,
    },
  );
}

const endpoints = (count: number, overrides = {}) =>
  Array.from({ length: count }, () => buildStoredWebhookEndpoint(overrides));

describe("listWebhookEndpoints", () => {
  it.each(["owner_1", "admin_1"])("lets %s read the list", async (userId) => {
    await expect(list(userId)).resolves.toMatchObject({ endpoints: [] });
  });

  it.each([
    ["a member", "member_1"],
    ["a non-member", "stranger"],
    ["an owner of another Organization", "owner_2"],
  ])("refuses %s", async (_, userId) => {
    await expect(list(userId)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
  });

  it("returns what a row shows, and no secret", async () => {
    const endpoint = buildStoredWebhookEndpoint({
      url: "https://hooks.example.com/ff",
      description: "Support desk",
      eventTypes: ["feedback.created", "feedback.status_changed"],
      coversAllProjects: false,
      projects: [{ id: "project_1", name: "Storefront" }],
    });

    const result = await list("owner_1", [endpoint]);

    expect(result.endpoints).toEqual([
      {
        id: endpoint.id,
        url: "https://hooks.example.com/ff",
        description: "Support desk",
        eventTypes: ["feedback.created", "feedback.status_changed"],
        coverage: {
          kind: "projects",
          projects: [{ id: "project_1", name: "Storefront" }],
        },
        payloadVersion: 1,
        health: { kind: "active" },
      },
    ]);
    expect(JSON.stringify(result)).not.toMatch(/secret/i);
  });

  it("lists only the caller's Organization's endpoints", async () => {
    const other = buildStoredWebhookEndpoint({ organizationId: "org_2" });
    const own = buildStoredWebhookEndpoint();

    const result = await list("owner_1", [other, own]);

    expect(result.endpoints.map((e) => e.id)).toEqual([own.id]);
  });

  it("reads an emptied chosen list as covering nothing", async () => {
    const result = await list("owner_1", [
      buildStoredWebhookEndpoint({ coversAllProjects: false, projects: [] }),
    ]);

    expect(result.endpoints[0]?.coverage).toEqual({ kind: "none" });
  });

  it("marks a Disabled endpoint", async () => {
    const result = await list("owner_1", [
      buildStoredWebhookEndpoint({
        disabledAt: new Date(),
        disabledCause: "member",
      }),
    ]);

    expect(result.endpoints[0]?.health).toEqual({ kind: "disabled" });
  });

  it("marks an endpoint whose Attempts are failing, with its Disabled date", async () => {
    const failingSince = new Date("2026-12-03T08:00:00Z");
    const result = await list("owner_1", [
      buildStoredWebhookEndpoint({ failingSince }),
    ]);

    expect(result.endpoints[0]?.health).toEqual({
      kind: "failing",
      since: failingSince,
      disablesAt: new Date(
        failingSince.getTime() + WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS,
      ),
      disablesAtNextFailure: false,
    });
  });

  it("marks a Disabled endpoint Disabled, never Failing", async () => {
    const result = await list("owner_1", [
      buildStoredWebhookEndpoint({
        disabledAt: NOW,
        disabledCause: "faster_fixes",
        failingSince: new Date("2026-11-28T08:00:00Z"),
      }),
    ]);

    expect(result.endpoints[0]?.health).toEqual({ kind: "disabled" });
  });

  it("drops a stored type the catalogue no longer holds", async () => {
    const result = await list("owner_1", [
      buildStoredWebhookEndpoint({
        eventTypes: ["feedback.created", "feedback.retired"],
      }),
    ]);

    expect(result.endpoints[0]?.eventTypes).toEqual(["feedback.created"]);
  });

  describe("ceiling", () => {
    it("allows another endpoint below the ceiling on the cloud", async () => {
      const result = await list(
        "owner_1",
        endpoints(WEBHOOK_ENDPOINT_CEILING - 1),
      );
      expect(result.canAddEndpoint).toBe(true);
    });

    it("refuses another endpoint at the ceiling, counting Disabled ones", async () => {
      const result = await list("owner_1", [
        ...endpoints(WEBHOOK_ENDPOINT_CEILING - 1),
        buildStoredWebhookEndpoint({ disabledAt: new Date() }),
      ]);
      expect(result.canAddEndpoint).toBe(false);
    });

    it("has no ceiling on a self-hosted instance", async () => {
      const result = await list(
        "owner_1",
        endpoints(WEBHOOK_ENDPOINT_CEILING + 5),
        { isCloud: false },
      );
      expect(result.canAddEndpoint).toBe(true);
    });
  });

  it("says whether webhooks are configured, and still lists without the key", async () => {
    const result = await list("owner_1", endpoints(1), {
      isConfigured: false,
    });
    expect(result.isConfigured).toBe(false);
    expect(result.endpoints).toHaveLength(1);
  });

  it("says whether the Plan includes webhooks", async () => {
    await expect(list("owner_1")).resolves.toMatchObject({
      hasWebhooksFeature: true,
    });
  });

  it("still lists every endpoint on a Plan without webhooks", async () => {
    const result = await list("owner_1", endpoints(2), {
      hasWebhooksFeature: false,
    });
    expect(result.hasWebhooksFeature).toBe(false);
    expect(result.endpoints).toHaveLength(2);
  });
});
