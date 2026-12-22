import type { prisma } from "@workspace/db";
import { describe, expect, it, vi } from "vitest";

import { disableEndedWebhookEndpoints } from "./disable-ended-webhook-endpoints";

type Endpoint = {
  id: string;
  payloadVersion: number;
  disabledAt: Date | null;
  disabledCause: string | null;
  disabledById: string | null;
};

const NOW = new Date("2028-01-13T09:00:00.000Z");

function endpoint(overrides: Partial<Endpoint> & { id: string }): Endpoint {
  return {
    payloadVersion: 1,
    disabledAt: null,
    disabledCause: null,
    disabledById: null,
    ...overrides,
  };
}

type Where = { id?: string; payloadVersion: number; disabledAt: null };

function matches(candidate: Endpoint, where: Where) {
  return (
    (where.id === undefined || candidate.id === where.id) &&
    candidate.payloadVersion === where.payloadVersion &&
    candidate.disabledAt === null
  );
}

function fakeWorld(endpoints: Endpoint[]) {
  const requested: string[] = [];
  const fake: unknown = {
    webhookEndpoint: {
      findMany: vi.fn(async ({ where }: { where: Where }) =>
        endpoints
          .filter((candidate) => matches(candidate, where))
          .map(({ id }) => ({ id })),
      ),
      updateMany: vi.fn(
        async ({ where, data }: { where: Where; data: Partial<Endpoint> }) => {
          const hit = endpoints.filter((candidate) =>
            matches(candidate, where),
          );
          for (const candidate of hit) Object.assign(candidate, data);
          return { count: hit.length };
        },
      ),
    },
  };
  const requestEmail = vi.fn(async (email: string, endpointId: string) => {
    requested.push(`${email}:${endpointId}`);
  });
  return { db: fake as typeof prisma, requestEmail, endpoints, requested };
}

describe("disableEndedWebhookEndpoints", () => {
  it("disables the enabled version 1 endpoints with the cause faster_fixes and asks for their email", async () => {
    const world = fakeWorld([
      endpoint({ id: "v1_enabled" }),
      endpoint({ id: "v2_enabled", payloadVersion: 2 }),
      endpoint({
        id: "v1_by_member",
        disabledAt: new Date("2027-12-01T00:00:00.000Z"),
        disabledCause: "member",
        disabledById: "user_1",
      }),
    ]);

    const result = await disableEndedWebhookEndpoints(
      { now: NOW, apiV1Enabled: false },
      world.db,
      world.requestEmail,
    );

    expect(result).toEqual({ disabledEndpointIds: ["v1_enabled"] });
    expect(world.endpoints).toEqual([
      endpoint({
        id: "v1_enabled",
        disabledAt: NOW,
        disabledCause: "faster_fixes",
      }),
      endpoint({ id: "v2_enabled", payloadVersion: 2 }),
      endpoint({
        id: "v1_by_member",
        disabledAt: new Date("2027-12-01T00:00:00.000Z"),
        disabledCause: "member",
        disabledById: "user_1",
      }),
    ]);
    expect(world.requested).toEqual(["endpointDisabled:v1_enabled"]);
  });

  it("does nothing while v1 is on, and enables nothing again", async () => {
    const disabled = endpoint({
      id: "v1_ended",
      disabledAt: NOW,
      disabledCause: "faster_fixes",
    });
    const world = fakeWorld([endpoint({ id: "v1_enabled" }), disabled]);

    const result = await disableEndedWebhookEndpoints(
      { now: NOW, apiV1Enabled: true },
      world.db,
      world.requestEmail,
    );

    expect(result).toEqual({ disabledEndpointIds: [] });
    expect(world.endpoints).toEqual([endpoint({ id: "v1_enabled" }), disabled]);
    expect(world.requested).toEqual([]);
  });

  it("emails nothing twice on a second run", async () => {
    const world = fakeWorld([endpoint({ id: "v1_enabled" })]);
    const run = () =>
      disableEndedWebhookEndpoints(
        { now: NOW, apiV1Enabled: false },
        world.db,
        world.requestEmail,
      );

    await run();
    await run();

    expect(world.requested).toEqual(["endpointDisabled:v1_enabled"]);
  });
});
