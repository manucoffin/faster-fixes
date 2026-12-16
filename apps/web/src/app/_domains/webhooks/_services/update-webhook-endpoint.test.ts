import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { WebhookEventTypeRefusedError } from "../_helpers/webhook-refusal-errors";
import { describe, expect, it, vi } from "vitest";
import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";
import type { WebhookEventType } from "../_types/webhook-event-type";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import { getWebhookEndpoint } from "./get-webhook-endpoint";
import { listWebhookEndpoints } from "./list-webhook-endpoints";
import { updateWebhookEndpoint } from "./update-webhook-endpoint";
import type { UpdateWebhookEndpointInput } from "./update-webhook-endpoint.schema";
import { WebhookEndpointUrlRefusedError } from "../_helpers/webhook-endpoint-url-refused-error";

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

const URL = "https://hooks.example.com/ff";
const DISABLED_AT = new Date(Date.UTC(2026, 11, 3));
const FAILING_SINCE = new Date(Date.UTC(2026, 10, 28));

const unchanged: UpdateWebhookEndpointInput = {
  endpointId: "endpoint_1",
  url: URL,
  description: "Support desk",
  eventTypes: ["feedback.created"],
  coversAllProjects: true,
  projectIds: [],
};

function setup({
  hasFeature = true,
  isCloud = true,
  refusal = null as WebhookEndpointUrlRefusal | null,
} = {}) {
  const memory = inMemoryWebhookEndpointStore({
    members,
    projects,
    users: [{ id: "owner_1", name: "Olivia Owner" }],
    endpoints: [
      buildStoredWebhookEndpoint({
        id: "endpoint_1",
        url: URL,
        description: "Support desk",
        disabledAt: DISABLED_AT,
        disabledCause: "faster_fixes",
        failingSince: FAILING_SINCE,
        failureEmailSent: true,
      }),
    ],
    signingSecrets: [
      {
        id: "secret_1",
        endpointId: "endpoint_1",
        secretEncrypted: "encrypted:secret_1",
        createdAt: FAILING_SINCE,
        expiresAt: null,
      },
    ],
  });
  const getUrlRefusal = vi.fn(() => Promise.resolve(refusal));
  const update = (
    input: Partial<UpdateWebhookEndpointInput> = {},
    userId = "owner_1",
  ) =>
    updateWebhookEndpoint(
      { ...unchanged, ...input, userId },
      {
        store: memory.store,
        hasWebhooksFeature: () => Promise.resolve(hasFeature),
        getUrlRefusal,
        isCloud,
      },
    );
  return { ...memory, getUrlRefusal, update };
}

describe("updateWebhookEndpoint", () => {
  it.each(["owner_1", "admin_1"])(
    "lets %s edit the URL, description, types and coverage",
    async (userId) => {
      const { update, store } = setup();

      await update(
        {
          url: "https://hooks.example.com/new",
          description: "Dashboard",
          eventTypes: ["feedback.status_changed", "feedback.created"],
          coversAllProjects: false,
          projectIds: ["project_1", "project_2", "project_1"],
        },
        userId,
      );

      const read = await getWebhookEndpoint(
        { endpointId: "endpoint_1", userId },
        { store },
      );
      expect(read).toMatchObject({
        url: "https://hooks.example.com/new",
        description: "Dashboard",
        eventTypes: ["feedback.status_changed", "feedback.created"],
        coverage: {
          kind: "projects",
          projects: [
            { id: "project_2", name: "Admin" },
            { id: "project_1", name: "Storefront" },
          ],
        },
      });
      const list = await listWebhookEndpoints(
        { organizationId: "org_1", userId },
        { store, isConfigured: true, isCloud: true },
      );
      expect(list.endpoints[0]).toMatchObject({
        url: "https://hooks.example.com/new",
        description: "Dashboard",
      });
    },
  );

  it("stores an empty description as none", async () => {
    const { update, endpoints } = setup();

    await update({ description: "" });

    expect(endpoints[0]?.description).toBeNull();
  });

  it("switches coverage from a chosen list to every Project and back", async () => {
    const { update, endpoints } = setup();

    await update({ coversAllProjects: false, projectIds: ["project_2"] });
    expect(endpoints[0]).toMatchObject({
      coversAllProjects: false,
      projects: [{ id: "project_2", name: "Admin" }],
    });

    await update({ coversAllProjects: true, projectIds: ["project_2"] });
    expect(endpoints[0]).toMatchObject({
      coversAllProjects: true,
      projects: [],
    });
  });

  it("does not run the URL check when the URL is unchanged", async () => {
    const { update, getUrlRefusal } = setup({ refusal: "privateAddress" });

    await update({ description: "Dashboard" });

    expect(getUrlRefusal).not.toHaveBeenCalled();
  });

  it("runs the URL check on a changed URL", async () => {
    const { update, getUrlRefusal } = setup();

    await update({ url: "https://hooks.example.com/new" });

    expect(getUrlRefusal).toHaveBeenCalledWith("https://hooks.example.com/new");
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
    "refuses a changed URL for %s with the registration sentence",
    async (refusal, message) => {
      const { update, endpoints } = setup({ refusal });

      const result = update({ url: "https://changed.example.com" });

      await expect(result).rejects.toBeInstanceOf(
        WebhookEndpointUrlRefusedError,
      );
      await expect(result).rejects.toMatchObject({ reason: refusal, message });
      expect(endpoints[0]?.url).toBe(URL);
    },
  );

  it("names WEBHOOK_ALLOWED_IP_RANGES in a private address refusal on a self-hosted instance", async () => {
    const { update } = setup({ refusal: "privateAddress", isCloud: false });

    await expect(update({ url: "http://10.0.0.5/hook" })).rejects.toThrow(
      "WEBHOOK_ALLOWED_IP_RANGES",
    );
  });

  it("refuses a Project of another Organization", async () => {
    const { update, endpoints } = setup();

    await expect(
      update({ coversAllProjects: false, projectIds: ["project_other"] }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(endpoints[0]?.coversAllProjects).toBe(true);
  });

  it("leaves the Signing secret, the Disabled state and the health fields untouched", async () => {
    const { update, endpoints, signingSecrets } = setup();

    await update({
      url: "https://hooks.example.com/new",
      coversAllProjects: false,
      projectIds: ["project_1"],
    });

    expect(endpoints[0]).toMatchObject({
      disabledAt: DISABLED_AT,
      disabledCause: "faster_fixes",
      failingSince: FAILING_SINCE,
      failureEmailSent: true,
    });
    expect(signingSecrets).toEqual([
      {
        id: "secret_1",
        endpointId: "endpoint_1",
        secretEncrypted: "encrypted:secret_1",
        createdAt: FAILING_SINCE,
        expiresAt: null,
      },
    ]);
  });

  it("keeps the endpoint's Payload version", async () => {
    const { update, endpoints } = setup();

    await update({ eventTypes: ["feedback.status_changed"] });

    expect(endpoints[0]?.payloadVersion).toBe(1);
  });

  it("refuses a type outside the catalogue of a version 1 endpoint, writing nothing", async () => {
    const { update, endpoints } = setup();

    await expect(
      update({
        url: "https://hooks.example.com/new",
        // A type of version 2 only, as a later catalogue will hold.
        eventTypes: ["feedback.created", "comment.created" as WebhookEventType],
      }),
    ).rejects.toThrow(
      new WebhookEventTypeRefusedError(
        1,
        "A version 1 endpoint does not receive comment.created.",
      ),
    );
    expect(endpoints[0]).toMatchObject({
      url: URL,
      eventTypes: ["feedback.created"],
    });
  });

  it("refuses a `member`", async () => {
    const { update, endpoints } = setup();

    await expect(
      update({ description: "Dashboard" }, "member_1"),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(endpoints[0]?.description).toBe("Support desk");
  });

  it.each(["stranger", "owner_2"])(
    "answers %s as not found",
    async (userId) => {
      const { update } = setup();

      await expect(
        update({ description: "Dashboard" }, userId),
      ).rejects.toBeInstanceOf(NotFoundError);
    },
  );

  it("answers an unknown endpoint as not found", async () => {
    const { update } = setup();

    await expect(update({ endpointId: "missing" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("refuses on a Plan without webhooks", async () => {
    const { update, endpoints } = setup({ hasFeature: false });

    await expect(update({ description: "Dashboard" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(endpoints[0]?.description).toBe("Support desk");
  });
});
