import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import {
  WebhookEventTypeRefusedError,
  WebhookPayloadVersionEndedError,
  WebhooksFeatureUnavailableError,
} from "../_helpers/webhook-refusal-errors";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";
import { describe, expect, it, vi } from "vitest";
import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";
import type { WebhookEventType } from "../_types/webhook-event-type";
import type { WebhookManager } from "../_types/webhook-manager";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import { getWebhookEndpoint } from "./get-webhook-endpoint";
import { listWebhookEndpoints } from "./list-webhook-endpoints";
import { updateWebhookEndpoint } from "./update-webhook-endpoint";
import type { UpdateWebhookEndpointInput } from "./update-webhook-endpoint.schema";
import type { StoredWebhookEndpoint } from "./_webhook-endpoint-store";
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
const NOW = new Date(Date.UTC(2026, 11, 16));

/** What an API caller sends: only the fields that change. */
type PatchInput = {
  url?: string;
  description?: string | null;
  eventTypes?: WebhookEventType[];
  coversAllProjects?: boolean;
  projectIds?: string[];
  disabled?: boolean;
} & WebhookManager;
const token = {
  apiToken: {
    id: "token_1",
    name: "Release bot",
    organizationId: "org_1",
    coversEveryProject: true,
  },
};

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
  apiV1Enabled = true,
  endpoint = {} as Partial<StoredWebhookEndpoint>,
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
        ...endpoint,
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
  const dependencies = {
    store: memory.store,
    now: () => NOW,
    hasWebhooksFeature: () => Promise.resolve(hasFeature),
    getUrlRefusal,
    isCloud,
    isApiV1Enabled: apiV1Enabled,
  };
  const update = (
    input: Partial<UpdateWebhookEndpointInput> = {},
    userId = "owner_1",
  ) => updateWebhookEndpoint({ ...unchanged, ...input, userId }, dependencies);
  const patch = (input: PatchInput) =>
    updateWebhookEndpoint({ endpointId: "endpoint_1", ...input }, dependencies);
  return { ...memory, getUrlRefusal, update, patch };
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

  describe("as a patch", () => {
    it("changes only the given fields and returns the endpoint as a read shows it", async () => {
      const { patch, getUrlRefusal } = setup();

      const result = await patch({ ...token, description: "Dashboard" });

      expect(result).toMatchObject({
        id: "endpoint_1",
        url: URL,
        description: "Dashboard",
        eventTypes: ["feedback.created"],
        coverage: { kind: "all" },
        payloadVersion: 1,
        disabled: { at: DISABLED_AT, cause: "faster_fixes" },
        failingSince: FAILING_SINCE,
      });
      expect(getUrlRefusal).not.toHaveBeenCalled();
    });

    it("clears the description with null", async () => {
      const { patch, endpoints } = setup();

      await patch({ ...token, description: null });

      expect(endpoints[0]?.description).toBeNull();
    });

    it("keeps a chosen list when the coverage is not given", async () => {
      const { patch, endpoints } = setup();
      await patch({
        ...token,
        coversAllProjects: false,
        projectIds: ["project_2"],
      });

      await patch({ ...token, eventTypes: ["feedback.status_changed"] });

      expect(endpoints[0]).toMatchObject({
        coversAllProjects: false,
        projects: [{ id: "project_2", name: "Admin" }],
        eventTypes: ["feedback.status_changed"],
      });
    });

    it("writes nothing when one given field is refused", async () => {
      const { patch, endpoints } = setup();

      await expect(
        patch({
          ...token,
          description: "Dashboard",
          coversAllProjects: false,
          projectIds: ["project_1", "project_other"],
        }),
      ).rejects.toMatchObject({ index: 1 });
      expect(endpoints[0]).toMatchObject({
        description: "Support desk",
        coversAllProjects: true,
      });
    });
  });

  describe("for an API token", () => {
    it("lets a token of the Organization covering every Project edit it", async () => {
      const { patch, endpoints } = setup();

      await patch({ ...token, url: "https://hooks.example.com/new" });

      expect(endpoints[0]?.url).toBe("https://hooks.example.com/new");
    });

    it("refuses a token restricted to some Projects", async () => {
      const { patch, endpoints } = setup();

      await expect(
        patch({
          apiToken: {
            id: "token_1",
            name: "Release bot",
            organizationId: "org_1",
            coversEveryProject: false,
          },
          description: "Dashboard",
        }),
      ).rejects.toBeInstanceOf(WebhooksCoverageRequiredError);
      expect(endpoints[0]?.description).toBe("Support desk");
    });

    it("answers a token of another Organization as not found", async () => {
      const { patch } = setup();

      await expect(
        patch({
          apiToken: {
            id: "token_1",
            name: "Release bot",
            organizationId: "org_2",
            coversEveryProject: true,
          },
          description: "Dashboard",
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it("refuses a token on a Plan without webhooks, writing nothing", async () => {
      const { patch, endpoints } = setup({ hasFeature: false });

      await expect(
        patch({ ...token, description: "Dashboard" }),
      ).rejects.toBeInstanceOf(WebhooksFeatureUnavailableError);
      expect(endpoints[0]?.description).toBe("Support desk");
    });

    it("refuses a type outside the catalogue of a version 1 endpoint", async () => {
      const { patch } = setup();

      await expect(
        patch({ ...token, eventTypes: ["feedback.updated"] }),
      ).rejects.toBeInstanceOf(WebhookEventTypeRefusedError);
    });
  });

  describe("disabled", () => {
    const enabled = {
      disabledAt: null,
      disabledCause: null,
      failingSince: FAILING_SINCE,
      failureEmailSent: true,
      payloadVersion: 2,
    };

    it("lets a token disable an endpoint and records the token", async () => {
      const { patch, endpoints } = setup({ endpoint: enabled });

      const read = await patch({ ...token, disabled: true });

      expect(endpoints[0]).toMatchObject({
        disabledAt: NOW,
        disabledCause: "member",
        disabledBy: null,
        disabledByToken: { id: "token_1", name: "Release bot" },
        failingSince: FAILING_SINCE,
      });
      expect(read.disabled).toEqual({
        at: NOW,
        cause: "member",
        reason: "member",
        byUserName: null,
        byTokenName: "Release bot",
      });
    });

    it("lets a Member disable an endpoint and records the Member", async () => {
      const { patch, endpoints } = setup({ endpoint: enabled });

      await patch({ userId: "owner_1", disabled: true });

      expect(endpoints[0]).toMatchObject({
        disabledAt: NOW,
        disabledCause: "member",
        disabledBy: { id: "owner_1", name: "Olivia Owner" },
        disabledByToken: null,
      });
    });

    it.each([
      ["a token", token],
      ["a Member", { userId: "owner_1" }],
    ])(
      "lets %s enable an endpoint Faster Fixes disabled, restarting the health clock",
      async (_, manager) => {
        const { patch, endpoints } = setup();

        const read = await patch({ ...manager, disabled: false });

        expect(endpoints[0]).toMatchObject({
          disabledAt: null,
          disabledCause: null,
          disabledByToken: null,
          failingSince: null,
          failureEmailSent: false,
        });
        expect(read.disabled).toBeNull();
      },
    );

    it("lets a token enable an endpoint another token disabled", async () => {
      const { patch, endpoints } = setup({
        endpoint: {
          disabledCause: "member",
          disabledByToken: { id: "token_2", name: "Deploy script" },
        },
      });

      await patch({ ...token, disabled: false });

      expect(endpoints[0]?.disabledAt).toBeNull();
      expect(endpoints[0]?.disabledByToken).toBeNull();
    });

    it.each([
      ["disabled", true, {}],
      ["enabled", false, enabled],
    ])(
      "changes nothing when it is already %s",
      async (_, disabled, endpoint) => {
        const { patch, endpoints } = setup({ endpoint });
        const before = { ...endpoints[0] };

        await patch({ ...token, disabled });

        expect(endpoints[0]).toEqual(before);
      },
    );

    it("applies other fields with it in the same write", async () => {
      const { patch, endpoints } = setup({ endpoint: enabled });

      await patch({ ...token, description: "Paused", disabled: true });

      expect(endpoints[0]).toMatchObject({
        description: "Paused",
        disabledAt: NOW,
      });
    });

    it("writes nothing when another field is refused", async () => {
      const { patch, endpoints } = setup({
        endpoint: enabled,
        refusal: "privateAddress",
      });

      await expect(
        patch({
          ...token,
          disabled: true,
          url: "https://hooks.example.com/new",
        }),
      ).rejects.toBeInstanceOf(WebhookEndpointUrlRefusedError);
      expect(endpoints[0]?.disabledAt).toBeNull();
    });

    it("refuses to enable a version 1 endpoint once API v1 is off, writing nothing", async () => {
      const { patch, endpoints } = setup({ apiV1Enabled: false });

      await expect(
        patch({ ...token, description: "Back", disabled: false }),
      ).rejects.toBeInstanceOf(WebhookPayloadVersionEndedError);
      expect(endpoints[0]).toMatchObject({
        description: "Support desk",
        disabledAt: DISABLED_AT,
      });
    });

    it("lets a version 1 endpoint be disabled once API v1 is off", async () => {
      const { patch, endpoints } = setup({
        apiV1Enabled: false,
        endpoint: { ...enabled, payloadVersion: 1 },
      });

      await patch({ ...token, disabled: true });

      expect(endpoints[0]?.disabledAt).toEqual(NOW);
    });

    it("refuses a `member` of the Organization", async () => {
      const { patch, endpoints } = setup({ endpoint: enabled });

      await expect(
        patch({ userId: "member_1", disabled: true }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(endpoints[0]?.disabledAt).toBeNull();
    });
  });
});
