import type { BetterAuthOptions } from "better-auth";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { getAuthTables } from "better-auth/db";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
const soleMemberOrganizations = vi.fn<() => Promise<Row[]>>();
const deletedOrganizations = vi.fn().mockResolvedValue({ count: 1 });
const storedFeedbacks = vi.fn<() => Promise<Row[]>>();
const storedAssets = vi.fn<() => Promise<Row[]>>();
const deletedAssets = vi.fn().mockResolvedValue({ count: 0 });
vi.mock("@workspace/db", () => ({
  prisma: {
    // Sign-up: the marketing preferences and the User's own Organization.
    marketingPreferences: { create: vi.fn() },
    organization: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      findMany: soleMemberOrganizations,
      findUnique: vi.fn().mockResolvedValue({ logo: null }),
      deleteMany: deletedOrganizations,
    },
    member: { findMany: vi.fn().mockResolvedValue([]) },
    // Deletion: the name copies, then the Organizations left without a Member.
    comment: { updateMany: vi.fn() },
    activityEntry: {
      updateMany: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
    },
    subscription: { findMany: vi.fn().mockResolvedValue([]) },
    testimonialRequest: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    feedback: { findMany: storedFeedbacks },
    video: { findMany: vi.fn().mockResolvedValue([]) },
    attachment: { findMany: vi.fn().mockResolvedValue([]) },
    asset: { findMany: storedAssets, deleteMany: deletedAssets },
  },
}));

const deleteStorageObjects = vi.fn(async (_keys: string[]) => ({
  errors: [],
}));
vi.mock("@/server/storage/objects", () => ({
  deleteStorageObjects,
  deleteStorageObject: vi.fn(),
}));
vi.mock("@/server/inngest", () => ({ inngest: { send: vi.fn() } }));

const { databaseHooks } = await import("./database-hooks");

/** Better Auth with the app's database hooks, on memory. */
function createAuth() {
  const options = {
    baseURL: "https://app.test",
    secret: "database-hooks-test-secret-of-32-chars",
    emailAndPassword: { enabled: true },
    user: { deleteUser: { enabled: true } },
    databaseHooks,
    telemetry: { enabled: false },
    logger: { disabled: true },
  } satisfies BetterAuthOptions;
  const db: Record<string, Record<string, unknown>[]> = {};
  for (const table of Object.values(getAuthTables(options))) {
    db[table.modelName] = [];
  }
  return betterAuth({ ...options, database: memoryAdapter(db) });
}

/** Sam, signed in, the only Member of the Organization `org_1`. */
async function samAlone() {
  const auth = createAuth();
  const { headers } = await auth.api.signUpEmail({
    body: { email: "sam@acme.test", name: "Sam", password: "a-long-password" },
    returnHeaders: true,
  });
  const cookie = headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  soleMemberOrganizations.mockResolvedValue([{ id: "org_1" }]);
  storedFeedbacks.mockResolvedValue([
    {
      screenshotId: "asset_shot",
      recordingId: null,
      audioSegments: [],
      joinedAudioId: null,
    },
  ]);
  storedAssets.mockResolvedValue([
    { id: "asset_shot", key: "screenshots/shot.png" },
  ]);
  return { auth, headers: new Headers({ cookie }) };
}

const deleteSam = (auth: ReturnType<typeof createAuth>, headers: Headers) =>
  auth.api.deleteUser({ body: { password: "a-long-password" }, headers });

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  soleMemberOrganizations.mockReset().mockResolvedValue([]);
  storedFeedbacks.mockReset().mockResolvedValue([]);
  storedAssets.mockReset().mockResolvedValue([]);
  deletedOrganizations.mockClear();
  deletedAssets.mockClear();
  deleteStorageObjects.mockClear();
});

describe("Deleting a User through Better Auth", () => {
  it("deletes the Organization they were the only Member of, with its files", async () => {
    const { auth, headers } = await samAlone();

    await deleteSam(auth, headers);

    expect(deletedOrganizations).toHaveBeenCalledExactlyOnceWith({
      where: { id: "org_1", members: { none: {} } },
    });
    expect(deleteStorageObjects).toHaveBeenCalledExactlyOnceWith([
      "screenshots/shot.png",
    ]);
    expect(deletedAssets).toHaveBeenCalledWith({
      where: { id: { in: ["asset_shot"] } },
    });
  });

  it("deletes no Organization for a User who shares all of theirs", async () => {
    const { auth, headers } = await samAlone();
    soleMemberOrganizations.mockResolvedValue([]);

    await deleteSam(auth, headers);

    expect(deletedOrganizations).not.toHaveBeenCalled();
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });

  it("still deletes the User when their Organizations cannot be read", async () => {
    const { auth, headers } = await samAlone();
    soleMemberOrganizations.mockRejectedValue(new Error("database down"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(deleteSam(auth, headers)).resolves.toMatchObject({
      success: true,
    });

    expect(logged).toHaveBeenCalled();
    expect(deletedOrganizations).not.toHaveBeenCalled();
    logged.mockRestore();
  });
});
