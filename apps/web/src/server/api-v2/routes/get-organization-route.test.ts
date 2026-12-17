import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiV2Prisma,
  apiV2Request,
  attachmentRows,
  ORGANIZATION_ID,
  resetApiV2Doubles,
  seedApiTokenScopes,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

const NOW = new Date("2026-12-14T10:00:00.000Z");

/** A stored counter whose window opened `minutesAgo` minutes ago. */
function counterRow(kind: "read" | "write", count: number, minutesAgo: number) {
  return {
    key: `v1:api:${kind}:${ORGANIZATION_ID}`,
    count,
    lastRequest: BigInt(NOW.getTime() - minutesAgo * 60_000),
  };
}

beforeEach(() => {
  resetApiV2Doubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  apiV2Prisma.project.count.mockResolvedValue(1);
  apiV2Prisma.member.count.mockResolvedValue(1);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("GET /api/v2/organization", () => {
  it("returns the Plan, its ceilings with what is used and the request budget", async () => {
    apiV2Prisma.rateLimit.findMany.mockResolvedValue([
      counterRow("read", 128, 30),
    ]);

    const response = await apiV2App.fetch(apiV2Request("/organization"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: ORGANIZATION_ID,
      name: "Acme Studio",
      plan: "free",
      projects: { limit: 1, used: 1 },
      members: { limit: 1, used: 1 },
      open_origins_per_project: { limit: 0 },
      request_budget: {
        reads: {
          limit: 1000,
          used: 128,
          resets_at: "2026-12-14T10:30:00.000Z",
        },
        writes: { limit: 300, used: 0, resets_at: null },
      },
      email_ceiling: {
        limit: 100,
        used: 0,
        resets_at: "2027-01-01T00:00:00.000Z",
      },
      invite_email_ceiling: { limit: 20, used: 0, resets_at: null },
      attachment_storage: { limit: 100_000_000, used: 0 },
    });
  });

  it("returns the Email ceiling of the billing period and the Invite email ceiling of the day", async () => {
    apiV2Prisma.subscription.findFirst.mockResolvedValue({
      plan: "pro",
      status: "active",
      periodStart: new Date("2026-12-03T08:00:00.000Z"),
      createdAt: new Date("2026-06-03T08:00:00.000Z"),
    });
    apiV2Prisma.emailCeilingUnit.count.mockResolvedValue(412);
    apiV2Prisma.rateLimit.findUnique.mockImplementation(
      async ({ where }: { where: { key: string } }) =>
        where.key === `v1:invite-email:${ORGANIZATION_ID}`
          ? {
              count: 3,
              lastRequest: BigInt(NOW.getTime() - 3 * 3_600_000),
            }
          : null,
    );

    const response = await apiV2App.fetch(apiV2Request("/organization"));
    const body = (await response.json()) as Record<string, unknown>;

    expect(body.email_ceiling).toEqual({
      limit: 5000,
      used: 412,
      resets_at: "2027-01-03T08:00:00.000Z",
    });
    expect(body.invite_email_ceiling).toEqual({
      limit: 200,
      used: 3,
      resets_at: "2026-12-15T07:00:00.000Z",
    });
    expect(apiV2Prisma.emailCeilingUnit.count).toHaveBeenCalledWith({
      where: {
        organizationId: ORGANIZATION_ID,
        createdAt: { gte: new Date("2026-12-03T08:00:00.000Z") },
      },
    });
  });

  it("publishes an instance administrator's override as the plain limit", async () => {
    apiV2Prisma.organization.findUnique.mockResolvedValue({
      id: ORGANIZATION_ID,
      name: "Acme Studio",
      emailCeilingOverride: 750,
    });
    apiV2Prisma.emailCeilingUnit.count.mockResolvedValue(120);

    const response = await apiV2App.fetch(apiV2Request("/organization"));
    const body = (await response.json()) as Record<string, unknown>;

    expect(body.email_ceiling).toEqual({
      limit: 750,
      used: 120,
      resets_at: "2027-01-01T00:00:00.000Z",
    });
    expect(JSON.stringify(body)).not.toMatch(/override/i);
  });

  it("publishes null where the Plan has no ceiling", async () => {
    apiV2Prisma.subscription.findFirst.mockResolvedValue({
      plan: "agency",
      status: "active",
      periodStart: new Date("2026-12-03T08:00:00.000Z"),
      createdAt: new Date("2026-06-03T08:00:00.000Z"),
    });
    apiV2Prisma.project.count.mockResolvedValue(42);

    const response = await apiV2App.fetch(apiV2Request("/organization"));

    expect(await response.json()).toMatchObject({
      plan: "agency",
      projects: { limit: null, used: 42 },
      members: { limit: null, used: 1 },
      open_origins_per_project: { limit: 10 },
      request_budget: {
        reads: { limit: 30000 },
        writes: { limit: 10000 },
      },
      email_ceiling: { limit: 25000 },
      invite_email_ceiling: { limit: 1000 },
    });
  });

  it("reads a counter whose window has ended as unused, and never past its ceiling", async () => {
    apiV2Prisma.rateLimit.findMany.mockResolvedValue([
      counterRow("read", 500, 90),
      counterRow("write", 5000, 10),
    ]);

    const response = await apiV2App.fetch(apiV2Request("/organization"));
    const { request_budget } = await response.json();

    expect(request_budget).toEqual({
      reads: { limit: 1000, used: 0, resets_at: null },
      writes: {
        limit: 300,
        used: 300,
        resets_at: "2026-12-14T10:50:00.000Z",
      },
    });
  });

  it("answers any token, whatever its scopes", async () => {
    seedApiTokenScopes([]);

    const response = await apiV2App.fetch(apiV2Request("/organization"));

    expect(response.status).toBe(200);
  });

  it("publishes no ceiling and no budget off the cloud", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");

    const response = await apiV2App.fetch(apiV2Request("/organization"));

    expect(await response.json()).toMatchObject({
      projects: { limit: null, used: 1 },
      members: { limit: null, used: 1 },
      open_origins_per_project: { limit: null },
      request_budget: {
        reads: { limit: null, used: 0, resets_at: null },
        writes: { limit: null, used: 0, resets_at: null },
      },
      email_ceiling: { limit: null, used: 0, resets_at: null },
      invite_email_ceiling: { limit: null, used: 0, resets_at: null },
      attachment_storage: { limit: null, used: 0 },
    });
    expect(apiV2Prisma.rateLimit.findMany).not.toHaveBeenCalled();
    expect(apiV2Prisma.emailCeilingUnit.count).not.toHaveBeenCalled();
  });

  it("publishes the bytes of the ready Attachments as the Attachment storage used, and gives deleted ones back at once", async () => {
    attachmentRows.push(
      {
        id: "a1",
        organizationId: ORGANIZATION_ID,
        size: 3_000_000,
        state: "ready",
      },
      {
        id: "a2",
        organizationId: ORGANIZATION_ID,
        size: 2_000_000,
        state: "ready",
      },
      {
        id: "a3",
        organizationId: ORGANIZATION_ID,
        size: 9_000_000,
        state: "uploading",
      },
    );

    const before = await apiV2App.fetch(apiV2Request("/organization"));
    attachmentRows.splice(0, 1);
    const after = await apiV2App.fetch(apiV2Request("/organization"));

    expect(
      ((await before.json()) as Record<string, unknown>).attachment_storage,
    ).toEqual({
      limit: 100_000_000,
      used: 5_000_000,
    });
    expect(
      ((await after.json()) as Record<string, unknown>).attachment_storage,
    ).toEqual({
      limit: 100_000_000,
      used: 2_000_000,
    });
  });

  it("answers 401 without a token", async () => {
    const response = await apiV2App.fetch(
      apiV2Request("/organization", { token: null }),
    );

    expect(response.status).toBe(401);
  });
});
