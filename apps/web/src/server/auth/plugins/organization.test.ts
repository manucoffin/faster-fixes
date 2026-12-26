import type { BetterAuthOptions } from "better-auth";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { getAuthTables } from "better-auth/db";
import { beforeEach, describe, expect, it, vi } from "vitest";

const deletedConsents = vi.fn().mockResolvedValue({ count: 0 });
const deletedRefreshTokens = vi.fn().mockResolvedValue({ count: 0 });

type Row = Record<string, unknown>;
const storedOrganization = vi.fn<() => Promise<Row | null>>();
const storedFeedbacks = vi.fn<() => Promise<Row[]>>();
const storedVideos = vi.fn<() => Promise<Row[]>>();
const storedAttachments = vi.fn<() => Promise<Row[]>>();
const storedAssets = vi.fn<() => Promise<Row[]>>();
const deletedAssets = vi.fn().mockResolvedValue({ count: 0 });
vi.mock("@workspace/db", () => ({
  prisma: {
    oauthConsent: { deleteMany: deletedConsents },
    oauthRefreshToken: { deleteMany: deletedRefreshTokens },
    testimonialRequest: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    organization: { findUnique: storedOrganization },
    feedback: { findMany: storedFeedbacks },
    video: { findMany: storedVideos },
    attachment: {
      // The Attachments as read before the deletion; gone once it ran.
      findMany: ({ where }: { where: { id?: unknown } }) =>
        where.id ? Promise.resolve([]) : storedAttachments(),
    },
    asset: { findMany: storedAssets, deleteMany: deletedAssets },
  },
}));

const deleteStorageObjects = vi.fn(async (_keys: string[]) => ({
  errors: [],
}));
const deleteStorageObject = vi.fn(async (_object: { key: string }) => {});
vi.mock("@/server/storage/objects", () => ({
  deleteStorageObjects,
  deleteStorageObject,
}));

const { organizationLeavePlugin, organizationPlugin } =
  await import("./organization");

const BASE_URL = "https://app.test";

/** Better Auth with the app's Organization plugins, on memory. */
function createAuth() {
  const options = {
    baseURL: BASE_URL,
    secret: "organization-plugin-test-secret-of-32-chars",
    emailAndPassword: { enabled: true },
    plugins: [organizationPlugin, organizationLeavePlugin],
    telemetry: { enabled: false },
    logger: { disabled: true },
  } satisfies BetterAuthOptions;
  const db: Record<string, Record<string, unknown>[]> = {};
  for (const table of Object.values(getAuthTables(options))) {
    db[table.modelName] = [];
  }
  return betterAuth({ ...options, database: memoryAdapter(db) });
}

type Auth = ReturnType<typeof createAuth>;

async function signUp(auth: Auth, email: string) {
  const { headers, response } = await auth.api.signUpEmail({
    body: { email, name: email, password: "a-long-password" },
    returnHeaders: true,
  });
  const cookie = headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  return { userId: response.user.id, headers: new Headers({ cookie }) };
}

/** Sam owns Acme, Alex is a `member` of it. */
async function acmeWithAlex() {
  const auth = createAuth();
  const sam = await signUp(auth, "sam@acme.test");
  const alex = await signUp(auth, "alex@acme.test");
  const acme = await auth.api.createOrganization({
    body: { name: "Acme", slug: "acme", isDefault: false },
    headers: sam.headers,
  });
  await auth.api.addMember({
    body: { userId: alex.userId, organizationId: acme.id, role: "member" },
  });
  return { auth, sam, alex, organizationId: acme.id };
}

beforeEach(() => {
  deletedConsents.mockClear();
  deletedRefreshTokens.mockClear();
  deletedAssets.mockClear();
  deleteStorageObjects.mockClear();
  deleteStorageObject.mockClear();
  storedOrganization.mockReset().mockResolvedValue({ logo: null });
  storedFeedbacks.mockReset().mockResolvedValue([]);
  storedVideos.mockReset().mockResolvedValue([]);
  storedAttachments.mockReset().mockResolvedValue([]);
  storedAssets.mockReset().mockResolvedValue([]);
});

describe("Better Auth's own Organization endpoints end the Member's MCP connections", () => {
  it("removing a Member ends their connections in that Organization", async () => {
    const { auth, sam, alex, organizationId } = await acmeWithAlex();

    await auth.api.removeMember({
      body: { memberIdOrEmail: "alex@acme.test", organizationId },
      headers: sam.headers,
    });

    const where = { userId: alex.userId, referenceId: organizationId };
    expect(deletedConsents).toHaveBeenCalledExactlyOnceWith({ where });
    expect(deletedRefreshTokens).toHaveBeenCalledExactlyOnceWith({ where });
  });

  it("leaving ends the Member's connections in that Organization", async () => {
    const { auth, alex, organizationId } = await acmeWithAlex();

    await auth.api.leaveOrganization({
      body: { organizationId },
      headers: alex.headers,
    });

    const where = { userId: alex.userId, referenceId: organizationId };
    expect(deletedConsents).toHaveBeenCalledExactlyOnceWith({ where });
    expect(deletedRefreshTokens).toHaveBeenCalledExactlyOnceWith({ where });
  });

  it("a refused leave ends nothing", async () => {
    const { auth, sam, organizationId } = await acmeWithAlex();

    await expect(
      auth.api.leaveOrganization({
        body: { organizationId },
        headers: sam.headers,
      }),
    ).rejects.toThrow();

    expect(deletedConsents).not.toHaveBeenCalled();
    expect(deletedRefreshTokens).not.toHaveBeenCalled();
  });
});

describe("Better Auth's own Organization deletion frees the stored files", () => {
  /** Acme stores a Screenshot, a Video, an Attachment and a logo. */
  function acmeStoresFiles(organizationId: string) {
    const logo = `organization-logos/${organizationId}/1.png`;
    storedOrganization.mockResolvedValue({ logo });
    storedFeedbacks.mockResolvedValue([
      {
        screenshotId: "asset_shot",
        recordingId: null,
        audioSegments: [],
        joinedAudioId: null,
      },
    ]);
    storedVideos.mockResolvedValue([
      { fileAssetId: "asset_video", posterAssetId: null },
    ]);
    storedAttachments.mockResolvedValue([
      { id: "attachment_1", organizationId, assetId: "asset_attachment" },
    ]);
    storedAssets.mockResolvedValue([
      { id: "asset_shot", key: "screenshots/shot.png" },
      { id: "asset_video", key: "videos/project_1/video_1/source.mp4" },
    ]);
    return { logo };
  }

  it("frees the files of its Projects, its Attachments and its logo", async () => {
    const { auth, sam, organizationId } = await acmeWithAlex();
    const { logo } = acmeStoresFiles(organizationId);

    await auth.api.deleteOrganization({
      body: { organizationId },
      headers: sam.headers,
    });

    expect(deleteStorageObjects).toHaveBeenCalledWith([
      "screenshots/shot.png",
      "videos/project_1/video_1/source.mp4",
    ]);
    expect(deletedAssets).toHaveBeenCalledWith({
      where: { id: { in: ["asset_shot", "asset_video"] } },
    });
    expect(deleteStorageObjects).toHaveBeenCalledWith([
      `attachments/${organizationId}/attachment_1/file`,
    ]);
    expect(deletedAssets).toHaveBeenCalledWith({
      where: { id: { in: ["asset_attachment"] } },
    });
    expect(deleteStorageObject).toHaveBeenCalledExactlyOnceWith({ key: logo });
  });

  it("a refused deletion frees nothing", async () => {
    const { auth, alex, organizationId } = await acmeWithAlex();
    acmeStoresFiles(organizationId);

    await expect(
      auth.api.deleteOrganization({
        body: { organizationId },
        headers: alex.headers,
      }),
    ).rejects.toThrow();

    expect(deleteStorageObjects).not.toHaveBeenCalled();
    expect(deleteStorageObject).not.toHaveBeenCalled();
    expect(deletedAssets).not.toHaveBeenCalled();
  });

  it("a deletion whose files cannot be read is refused, and frees nothing", async () => {
    const { auth, sam, organizationId } = await acmeWithAlex();
    acmeStoresFiles(organizationId);
    storedFeedbacks.mockRejectedValue(new Error("database unreachable"));

    await expect(
      auth.api.deleteOrganization({
        body: { organizationId },
        headers: sam.headers,
      }),
    ).rejects.toThrow();

    const organizations = await auth.api.listOrganizations({
      headers: sam.headers,
    });
    expect(organizations.map(({ id }) => id)).toContain(organizationId);
    expect(deleteStorageObjects).not.toHaveBeenCalled();
    expect(deletedAssets).not.toHaveBeenCalled();
  });

  it("a cleanup that fails does not fail the deletion", async () => {
    const { auth, sam, organizationId } = await acmeWithAlex();
    acmeStoresFiles(organizationId);
    storedAssets.mockRejectedValue(new Error("database unreachable"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      auth.api.deleteOrganization({
        body: { organizationId },
        headers: sam.headers,
      }),
    ).resolves.toMatchObject({ id: organizationId });

    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });
});
