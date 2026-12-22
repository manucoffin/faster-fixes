import type { BetterAuthOptions } from "better-auth";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { getAuthTables } from "better-auth/db";
import { beforeEach, describe, expect, it, vi } from "vitest";

const deletedConsents = vi.fn().mockResolvedValue({ count: 0 });
const deletedRefreshTokens = vi.fn().mockResolvedValue({ count: 0 });
vi.mock("@workspace/db", () => ({
  prisma: {
    oauthConsent: { deleteMany: deletedConsents },
    oauthRefreshToken: { deleteMany: deletedRefreshTokens },
  },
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
