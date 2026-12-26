/**
 * Contract tests: they pin what a User coming back from GitHub's authorization
 * screen observes (status, redirect target, error query parameter, state
 * cookie). Only an installation GitHub lists for that User is recorded: the App
 * itself can read every installation, so the id alone proves nothing.
 */

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const BASE_URL = "https://app.test";
const REDIRECT_URI = `${BASE_URL}/api/github/callback`;
const INSTALLATION_ID = 42;
const ORGANIZATION_ID = "org_1";
const USER_ID = "user_1";
const MEMBER_ID = "member_1";
const STATE = `random_value.${INSTALLATION_ID}`;
const TOKEN_URL = "https://github.com/login/oauth/access_token";

const callbackPrisma = {
  member: { findFirst: vi.fn() },
  gitHubInstallation: { upsert: vi.fn() },
};

const getSessionDouble = vi.fn();
const getFullOrganizationDouble = vi.fn();
const fetchDouble = vi.fn<typeof fetch>();

vi.mock("@workspace/db", () => ({ prisma: callbackPrisma }));

vi.mock("@/server/auth", () => ({
  auth: {
    api: {
      getSession: getSessionDouble,
      getFullOrganization: getFullOrganizationDouble,
    },
  },
}));

const { GET } = await import("./route");

type CallbackRequestInit = {
  code?: string | null;
  state?: string | null;
  error?: string;
  cookieState?: string | null;
};

function callbackRequest({
  code = "oauth_code",
  state = STATE,
  error,
  cookieState = STATE,
}: CallbackRequestInit = {}) {
  const url = new URL(REDIRECT_URI);
  if (code) url.searchParams.set("code", code);
  if (state) url.searchParams.set("state", state);
  if (error) url.searchParams.set("error", error);

  const headers = new Headers();
  if (cookieState) headers.set("cookie", `github_oauth_state=${cookieState}`);
  return new NextRequest(url, { headers });
}

function installation(id: number, avatarUrl?: string) {
  return {
    id,
    account: { login: "acme", type: "Organization", avatar_url: avatarUrl },
  };
}

/** GitHub: the token exchange, then one page of installations per call. */
function gitHubAnswers({
  token = { access_token: "user_token" },
  pages = [[installation(INSTALLATION_ID, "https://avatars.test/acme.png")]],
}: {
  token?: Record<string, string>;
  pages?: ReturnType<typeof installation>[][];
} = {}) {
  fetchDouble.mockImplementation(async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.href === TOKEN_URL) return Response.json(token);
    const page = Number(url.searchParams.get("page"));
    return Response.json({ installations: pages[page - 1] ?? [] });
  });
}

function location(response: Response) {
  return response.headers.get("location");
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchDouble);
  vi.stubEnv("BETTER_AUTH_URL", BASE_URL);
  vi.stubEnv("GITHUB_CLIENT_ID", "client_id");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "client_secret");
  getSessionDouble.mockResolvedValue({ user: { id: USER_ID } });
  getFullOrganizationDouble.mockResolvedValue({ id: ORGANIZATION_ID });
  callbackPrisma.member.findFirst.mockResolvedValue({ id: MEMBER_ID });
  callbackPrisma.gitHubInstallation.upsert.mockResolvedValue({});
  gitHubAnswers();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("GET /api/github/callback", () => {
  it.each<[string, CallbackRequestInit]>([
    ["github_oauth_access_denied", { error: "access_denied" }],
    ["github_missing_code_or_state", { code: null }],
    ["github_missing_code_or_state", { state: null }],
    ["github_state_mismatch", { cookieState: null }],
    ["github_state_mismatch", { state: "random_value.43" }],
  ])("answers %s before it asks GitHub for %j", async (error, init) => {
    const response = await GET(callbackRequest(init));

    expect(response.status).toBe(307);
    expect(location(response)).toBe(`${BASE_URL}/integrations?error=${error}`);
    expect(fetchDouble).not.toHaveBeenCalled();
  });

  it.each([
    ["not_authenticated", () => getSessionDouble.mockResolvedValue(null)],
    ["no_active_org", () => getFullOrganizationDouble.mockResolvedValue(null)],
    [
      "insufficient_role",
      () => callbackPrisma.member.findFirst.mockResolvedValue(null),
    ],
  ])("answers %s before it spends the code", async (error, arrange) => {
    arrange();

    const response = await GET(callbackRequest());

    expect(location(response)).toBe(`${BASE_URL}/integrations?error=${error}`);
    expect(fetchDouble).not.toHaveBeenCalled();
  });

  it("refuses a code GitHub does not accept", async () => {
    gitHubAnswers({ token: { error: "bad_verification_code" } });

    const response = await GET(callbackRequest());

    expect(location(response)).toBe(
      `${BASE_URL}/integrations?error=github_token_exchange_failed`,
    );
    expect(callbackPrisma.gitHubInstallation.upsert).not.toHaveBeenCalled();
  });

  it("refuses an installation the GitHub user cannot access", async () => {
    gitHubAnswers({ pages: [[installation(7)]] });

    const response = await GET(callbackRequest());

    expect(location(response)).toBe(
      `${BASE_URL}/integrations?error=installation_not_found`,
    );
    expect(callbackPrisma.gitHubInstallation.upsert).not.toHaveBeenCalled();
  });

  it("records the Installation and lands back on the integrations screen", async () => {
    const response = await GET(callbackRequest());

    expect(response.status).toBe(307);
    expect(location(response)).toBe(
      `${BASE_URL}/integrations?github=connected`,
    );
    expect(response.headers.get("set-cookie")).toContain(
      "github_oauth_state=;",
    );
    expect(callbackPrisma.gitHubInstallation.upsert).toHaveBeenCalledWith({
      where: { installationId: INSTALLATION_ID },
      update: {
        accountLogin: "acme",
        accountType: "Organization",
        accountAvatarUrl: "https://avatars.test/acme.png",
      },
      create: {
        organizationId: ORGANIZATION_ID,
        installationId: INSTALLATION_ID,
        accountLogin: "acme",
        accountType: "Organization",
        accountAvatarUrl: "https://avatars.test/acme.png",
        installedById: MEMBER_ID,
      },
    });

    const listCall = fetchDouble.mock.calls[1];
    expect(new Headers(listCall?.[1]?.headers).get("authorization")).toBe(
      "token user_token",
    );
  });

  it("finds an installation past the first page and stores a missing avatar as null", async () => {
    const firstPage = Array.from({ length: 100 }, (_, i) =>
      installation(1000 + i),
    );
    gitHubAnswers({ pages: [firstPage, [installation(INSTALLATION_ID)]] });

    await GET(callbackRequest());

    expect(callbackPrisma.gitHubInstallation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ accountAvatarUrl: null }),
      }),
    );
  });
});
