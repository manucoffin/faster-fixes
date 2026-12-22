import { ForbiddenError } from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import type {
  StoredWebhookEndpoint,
  WebhookEndpointPageSort,
} from "./_webhook-endpoint-store";
import { listWebhookEndpointPage } from "./list-webhook-endpoint-page";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";

const NOW = new Date("2026-12-04T12:00:00Z");

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];

const NEWEST_FIRST: WebhookEndpointPageSort = {
  field: "createdAt",
  direction: "desc",
};

type Manager =
  | { userId: string }
  | {
      apiToken: {
        id: string;
        name: string;
        organizationId: string;
        coversEveryProject: boolean;
      };
    };

function page(
  manager: Manager,
  endpoints: StoredWebhookEndpoint[] = [],
  {
    sort = NEWEST_FIRST,
    after = null,
    limit = 50,
    isApiV1Enabled = true,
  }: {
    sort?: WebhookEndpointPageSort;
    after?: { value: Date; id: string } | null;
    limit?: number;
    isApiV1Enabled?: boolean;
  } = {},
) {
  const { store } = inMemoryWebhookEndpointStore({ members, endpoints });
  return listWebhookEndpointPage(
    { organizationId: "org_1", sort, after, limit, ...manager },
    { store, now: () => NOW, isApiV1Enabled },
  );
}

const token = (organizationId = "org_1", coversEveryProject = true) => ({
  apiToken: {
    id: "token_1",
    name: "Release bot",
    organizationId,
    coversEveryProject,
  },
});

describe("listWebhookEndpointPage", () => {
  it.each([
    ["an owner", { userId: "owner_1" }],
    ["an admin", { userId: "admin_1" }],
    ["a token covering every Project", token()],
  ])("lets %s read the list", async (_, manager) => {
    await expect(page(manager)).resolves.toEqual({ items: [], next: null });
  });

  it.each([
    ["a member", { userId: "member_1" }],
    ["an owner of another Organization", { userId: "owner_2" }],
    ["a token of another Organization", token("org_2")],
  ])("refuses %s", async (_, manager) => {
    await expect(page(manager)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
  });

  it("refuses a token restricted to some Projects", async () => {
    await expect(page(token("org_1", false))).rejects.toBeInstanceOf(
      WebhooksCoverageRequiredError,
    );
  });

  it("lists the Organization's endpoints only, Disabled ones included", async () => {
    const endpoints = [
      buildStoredWebhookEndpoint({ id: "mine" }),
      buildStoredWebhookEndpoint({
        id: "mine_disabled",
        disabledAt: NOW,
        disabledCause: "member",
      }),
      buildStoredWebhookEndpoint({ id: "theirs", organizationId: "org_2" }),
    ];

    const { items } = await page(token(), endpoints);

    expect(items.map((item) => item.id)).toEqual(["mine_disabled", "mine"]);
  });

  it("returns the Disabled state, the health and the dates of each endpoint", async () => {
    const failingSince = new Date("2026-12-03T00:00:00Z");
    const endpoint = buildStoredWebhookEndpoint({
      id: "ended",
      payloadVersion: 1,
      disabledAt: NOW,
      disabledCause: "faster_fixes",
      failingSince,
      createdAt: new Date("2026-12-01T00:00:00Z"),
      updatedAt: new Date("2026-12-04T00:00:00Z"),
    });

    const { items } = await page({ userId: "owner_1" }, [endpoint], {
      isApiV1Enabled: false,
    });

    expect(items[0]).toMatchObject({
      id: "ended",
      payloadVersion: 1,
      disabled: { at: NOW, reason: "payload_version_ended" },
      failingSince,
      createdAt: new Date("2026-12-01T00:00:00Z"),
      updatedAt: new Date("2026-12-04T00:00:00Z"),
    });
  });

  it("pages by updated_at without skipping or repeating an endpoint", async () => {
    const at = (day: number) => new Date(Date.UTC(2026, 11, day));
    const endpoints = [
      buildStoredWebhookEndpoint({ id: "a", updatedAt: at(3) }),
      buildStoredWebhookEndpoint({ id: "b", updatedAt: at(1) }),
      // A tie on the sort value, broken by id.
      buildStoredWebhookEndpoint({ id: "c", updatedAt: at(3) }),
    ];
    const sort: WebhookEndpointPageSort = {
      field: "updatedAt",
      direction: "asc",
    };

    const first = await page(token(), endpoints, { sort, limit: 2 });
    const second = await page(token(), endpoints, {
      sort,
      limit: 2,
      after: first.next,
    });

    expect([...first.items, ...second.items].map((item) => item.id)).toEqual([
      "b",
      "a",
      "c",
    ]);
    expect(first.next).toEqual({ value: at(3), id: "a" });
    expect(second.next).toBeNull();
  });
});
