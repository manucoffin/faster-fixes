import { getAuthTables } from "@better-auth/core/db";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readSocialProviders } from "./social-providers";

const BASE_URL = "https://app.test";
const CREDENTIALS = {
  GITHUB_SIGN_IN_CLIENT_ID: "client-id",
  GITHUB_SIGN_IN_CLIENT_SECRET: "client-secret",
};

type StoredUser = { id: string; email: string; emailVerified: boolean };

/** GitHub's three endpoints, for a person whose address is `verified` or not. */
function stubGitHub({ verified }: { verified: boolean }) {
  vi.stubGlobal("fetch", (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith("https://github.com/login/oauth/access_token")) {
      return Promise.resolve(
        Response.json({ access_token: "gho_token", token_type: "bearer" }),
      );
    }
    if (url === "https://api.github.com/user") {
      return Promise.resolve(
        Response.json({ id: 42, login: "ada", name: "Ada", email: null }),
      );
    }
    if (url === "https://api.github.com/user/emails") {
      return Promise.resolve(
        Response.json([{ email: "ada@example.com", primary: true, verified }]),
      );
    }
    return Promise.reject(new Error(`Unexpected request to ${url}`));
  });
}

/** Goes to GitHub from `/login` and comes back with a code. */
async function signInWithGitHub(users: StoredUser[] = []) {
  const options = {
    baseURL: BASE_URL,
    secret: "social-providers-test-secret-of-at-least-32-chars",
    socialProviders: readSocialProviders(CREDENTIALS),
    telemetry: { enabled: false },
    logger: { disabled: true },
  } satisfies BetterAuthOptions;
  const db: Record<string, Record<string, unknown>[]> = {};
  for (const table of Object.values(getAuthTables(options))) {
    db[table.modelName] = [];
  }
  db.user = users.map((user) => ({ name: "Ada", ...user }));
  const auth = betterAuth({ ...options, database: memoryAdapter(db) });

  const start = await auth.handler(
    new Request(`${BASE_URL}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE_URL },
      body: JSON.stringify({
        provider: "github",
        callbackURL: "/account",
        errorCallbackURL: "/login?nextUrl=%2Finbox",
      }),
    }),
  );
  const { url } = (await start.json()) as { url: string };
  const authorizeUrl = new URL(url);
  const cookie = start.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");

  const callback = await auth.handler(
    new Request(
      `${BASE_URL}/api/auth/callback/github?code=code&state=${authorizeUrl.searchParams.get("state")}`,
      { headers: { cookie } },
    ),
  );
  return { authorizeUrl, db, location: callback.headers.get("Location") };
}

describe("GitHub sign-in", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is not offered until both credentials are set", () => {
    expect(readSocialProviders({})).toEqual({});
    expect(
      readSocialProviders({ ...CREDENTIALS, GITHUB_SIGN_IN_CLIENT_SECRET: "" }),
    ).toEqual({});
  });

  it("asks GitHub for the profile and the email address only", async () => {
    stubGitHub({ verified: true });

    const { authorizeUrl } = await signInWithGitHub();

    expect(authorizeUrl.searchParams.get("scope")).toBe("read:user user:email");
    expect(authorizeUrl.searchParams.get("redirect_uri")).toBe(
      `${BASE_URL}/api/auth/callback/github`,
    );
  });

  it("creates a verified User from a verified address", async () => {
    stubGitHub({ verified: true });

    const { db, location } = await signInWithGitHub();

    expect(location).toBe("/account");
    expect(db.user).toEqual([
      expect.objectContaining({
        email: "ada@example.com",
        emailVerified: true,
      }),
    ]);
    expect(db.session).toHaveLength(1);
  });

  it("opens no session for an address GitHub has not verified", async () => {
    stubGitHub({ verified: false });

    const { db, location } = await signInWithGitHub();

    expect(location).toBe("/login?nextUrl=%2Finbox&error=email_not_verified");
    expect(db.session).toEqual([]);
  });

  it("signs in to the existing User of the same verified address", async () => {
    stubGitHub({ verified: true });

    const { db, location } = await signInWithGitHub([
      { id: "user_1", email: "ada@example.com", emailVerified: true },
    ]);

    expect(location).toBe("/account");
    expect(db.user).toHaveLength(1);
    expect(db.account).toEqual([
      expect.objectContaining({ userId: "user_1", providerId: "github" }),
    ]);
  });

  it("refuses to link a User whose own address was never verified", async () => {
    stubGitHub({ verified: true });

    const { db, location } = await signInWithGitHub([
      { id: "user_1", email: "ada@example.com", emailVerified: false },
    ]);

    expect(location).toBe("/login?nextUrl=%2Finbox&error=account_not_linked");
    expect(db.session).toEqual([]);
  });
});
