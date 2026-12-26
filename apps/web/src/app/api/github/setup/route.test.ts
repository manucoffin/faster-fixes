/**
 * Contract tests: they pin what a User coming back from the GitHub App
 * installation observes (status, redirect target, error query parameter, state
 * cookie). Anyone can open this URL with any installation id, so it records
 * nothing and hands over to GitHub, whose answer `/api/github/callback` checks.
 *
 * A test here that has to change is a broken contract: the setup URL is
 * registered in the GitHub App and its redirect targets are what the
 * integrations screen reads to tell the User what happened.
 */

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const BASE_URL = "https://app.test";
const INSTALLATION_ID = 42;
const ORGANIZATION_ID = "org_1";
const USER_ID = "user_1";
const MEMBER_ID = "member_1";

const CLIENT_ID = "github_client_id";

const setupPrisma = {
  member: { findFirst: vi.fn() },
  gitHubInstallation: { upsert: vi.fn() },
};

const getSessionDouble = vi.fn();
const getFullOrganizationDouble = vi.fn();

vi.mock("@workspace/db", () => ({ prisma: setupPrisma }));

vi.mock("@/server/auth", () => ({
  auth: {
    api: {
      getSession: getSessionDouble,
      getFullOrganization: getFullOrganizationDouble,
    },
  },
}));

const { GET } = await import("./route");

type SetupRequestInit = {
  installationId?: string | null;
  setupAction?: string | null;
};

function setupRequest(init: SetupRequestInit = {}) {
  const { installationId = String(INSTALLATION_ID), setupAction = "install" } =
    init;

  const url = new URL(`${BASE_URL}/api/github/setup`);
  if (installationId) url.searchParams.set("installation_id", installationId);
  if (setupAction) url.searchParams.set("setup_action", setupAction);

  return new NextRequest(url, { method: "GET" });
}

function location(response: Response) {
  return response.headers.get("location");
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("BETTER_AUTH_URL", BASE_URL);
  vi.stubEnv("GITHUB_CLIENT_ID", CLIENT_ID);
  getSessionDouble.mockResolvedValue({ user: { id: USER_ID } });
  getFullOrganizationDouble.mockResolvedValue({ id: ORGANIZATION_ID });
  setupPrisma.member.findFirst.mockResolvedValue({ id: MEMBER_ID });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/github/setup", () => {
  it.each([null, "42abc", "abc"])(
    "refuses the installation id %s",
    async (id) => {
      const response = await GET(setupRequest({ installationId: id }));

      expect(response.status).toBe(307);
      expect(location(response)).toBe(
        `${BASE_URL}/integrations?error=missing_installation_id`,
      );
      expect(getSessionDouble).not.toHaveBeenCalled();
    },
  );

  it("sends a signed out caller to the login screen with the callback url", async () => {
    getSessionDouble.mockResolvedValue(null);

    const response = await GET(setupRequest());

    expect(response.status).toBe(307);
    expect(location(response)).toBe(
      `${BASE_URL}/login?nextUrl=${encodeURIComponent(
        `${BASE_URL}/api/github/setup?installation_id=${INSTALLATION_ID}&setup_action=install`,
      )}`,
    );
    expect(setupPrisma.gitHubInstallation.upsert).not.toHaveBeenCalled();
  });

  it("defaults the callback setup action when the query parameter is missing", async () => {
    getSessionDouble.mockResolvedValue(null);

    const response = await GET(setupRequest({ setupAction: null }));

    expect(location(response)).toBe(
      `${BASE_URL}/login?nextUrl=${encodeURIComponent(
        `${BASE_URL}/api/github/setup?installation_id=${INSTALLATION_ID}&setup_action=install`,
      )}`,
    );
  });

  it("refuses a caller with no active Organization", async () => {
    getFullOrganizationDouble.mockResolvedValue(null);

    const response = await GET(setupRequest());

    expect(response.status).toBe(307);
    expect(location(response)).toBe(
      `${BASE_URL}/integrations?error=no_active_org`,
    );
    expect(setupPrisma.member.findFirst).not.toHaveBeenCalled();
  });

  it("refuses a caller who is not an owner or admin Member", async () => {
    setupPrisma.member.findFirst.mockResolvedValue(null);

    const response = await GET(setupRequest());

    expect(response.status).toBe(307);
    expect(location(response)).toBe(
      `${BASE_URL}/integrations?error=insufficient_role`,
    );
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("looks the caller up among the owners and admins of the active Organization", async () => {
    await GET(setupRequest());

    expect(setupPrisma.member.findFirst).toHaveBeenCalledWith({
      where: {
        organizationId: ORGANIZATION_ID,
        userId: USER_ID,
        role: { in: ["owner", "admin"] },
      },
    });
  });

  it("says so when the App has no OAuth client configured", async () => {
    vi.stubEnv("GITHUB_CLIENT_ID", "");

    const response = await GET(setupRequest());

    expect(location(response)).toBe(
      `${BASE_URL}/integrations?error=github_not_configured`,
    );
  });

  it("sends the User to GitHub to prove access, and records nothing", async () => {
    const response = await GET(setupRequest());

    expect(response.status).toBe(307);
    const authorizeUrl = new URL(location(response) ?? "");
    expect(authorizeUrl.origin + authorizeUrl.pathname).toBe(
      "https://github.com/login/oauth/authorize",
    );
    expect(authorizeUrl.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(authorizeUrl.searchParams.get("redirect_uri")).toBe(
      `${BASE_URL}/api/github/callback`,
    );

    const state = authorizeUrl.searchParams.get("state");
    expect(state).toMatch(new RegExp(`^[0-9a-f]{64}\\.${INSTALLATION_ID}$`));
    expect(response.headers.get("set-cookie")).toContain(
      `github_oauth_state=${state};`,
    );
    expect(setupPrisma.gitHubInstallation.upsert).not.toHaveBeenCalled();
  });
});
