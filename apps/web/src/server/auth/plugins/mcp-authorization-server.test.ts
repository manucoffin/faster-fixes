import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../../api-v2/api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const {
  addMembership,
  answerConsent,
  authorizationRequestUrl,
  authorize,
  CLAUDE_CODE_CLIENT_ID,
  codeChallengeOf,
  connect,
  continueAfterPicking,
  createScriptedMcpServer,
  exchangeCode,
  pickAndContinue,
  pickOrganization,
  readJwtClaims,
  refresh,
  signUp,
  TEST_BASE_URL,
  updateCookies,
} = await import("../scripted-mcp-client");

const READ_SCOPES = "feedbacks:read comments:read projects:read reviewers:read";

/** A signed-in Member of Acme, as the `role` given. */
async function signedInMember(role = "owner") {
  const server = createScriptedMcpServer();
  const cookie = await signUp(server);
  const organizationId = addMembership(server, { role });
  return { server, cookie, organizationId };
}

describe("A client registers by its Client ID Metadata Document", () => {
  it("is registered from the document its client_id names, and the signed-in Member is sent to the consent page", async () => {
    const { server, cookie } = await signedInMember();

    const response = await server.fetch(authorizationRequestUrl(), {
      headers: { cookie },
      redirect: "manual",
    });

    expect(response.status).toBe(302);
    const location = new URL(
      response.headers.get("Location") ?? "",
      TEST_BASE_URL,
    );
    expect(location.pathname).toBe("/mcp/consent");
    expect(location.searchParams.get("client_id")).toBe(CLAUDE_CODE_CLIENT_ID);
    expect(server.db.oauthClient).toEqual([
      expect.objectContaining({
        clientId: CLAUDE_CODE_CLIENT_ID,
        clientDiscoveryId: "cimd",
        name: "Claude Code",
      }),
    ]);
  });

  it("registers no client whose document cannot be fetched", async () => {
    const server = createScriptedMcpServer({ clientDocuments: {} });
    const cookie = await signUp(server);

    const response = await server.fetch(authorizationRequestUrl(), {
      headers: { cookie },
      redirect: "manual",
    });

    expect(
      new URL(response.headers.get("Location") ?? "/", TEST_BASE_URL).pathname,
    ).not.toBe("/mcp/consent");
    expect(server.db.oauthClient).toEqual([]);
  });

  it("serves no registration endpoint", async () => {
    const server = createScriptedMcpServer();

    const response = await server.fetch(
      `${TEST_BASE_URL}/api/auth/oauth2/register`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_name: "Anyone",
          redirect_uris: ["http://localhost:5555/callback"],
          token_endpoint_auth_method: "none",
        }),
      },
    );

    expect(response.ok).toBe(false);
    expect(server.db.oauthClient).toEqual([]);
  });

  it("does not hand a session's JWT to the browser", async () => {
    const server = createScriptedMcpServer();
    const cookie = await signUp(server);

    const response = await server.fetch(`${TEST_BASE_URL}/api/auth/token`, {
      headers: { cookie },
    });

    expect(response.status).toBe(404);
  });
});

describe("A Member of one Organization consents", () => {
  it("gets its tokens after Allow, and the consent holds the Member, the client, the Organization and the checked scopes", async () => {
    const { server, cookie, organizationId } = await signedInMember();

    const tokens = await connect(server, cookie, {
      scope: `${READ_SCOPES} offline_access`,
    });

    expect(tokens.refresh_token).toEqual(expect.any(String));
    expect(readJwtClaims(tokens.access_token)).toMatchObject({
      organization_id: organizationId,
      aud: `${TEST_BASE_URL}/api/mcp`,
    });
    const [user] = server.db.user ?? [];
    expect(server.db.oauthConsent).toEqual([
      expect.objectContaining({
        userId: user?.id,
        clientId: CLAUDE_CODE_CLIENT_ID,
        referenceId: organizationId,
        scopes: expect.arrayContaining([
          ...READ_SCOPES.split(" "),
          "offline_access",
        ]),
      }),
    ]);
  });

  it.each([
    ["no prompt", undefined],
    ["prompt=consent", "consent"],
  ])("is shown the consent page with %s", async (_case, prompt) => {
    const { server, cookie } = await signedInMember();

    const location = await authorize(server, cookie, prompt ? { prompt } : {});

    expect(location.pathname).toBe("/mcp/consent");
  });

  it("is shown the consent page after signing in again on prompt=login, with no loop", async () => {
    const { server, cookie } = await signedInMember();

    const loginPage = await authorize(server, cookie, { prompt: "login" });
    expect(loginPage.pathname).toBe("/login");

    const signIn = await server.fetch(
      `${TEST_BASE_URL}/api/auth/sign-in/email`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: TEST_BASE_URL,
          cookie,
        },
        body: JSON.stringify({
          email: "alex@acme.test",
          password: "a-long-password",
          oauth_query: loginPage.search.slice(1),
        }),
      },
    );
    const { url } = (await signIn.json()) as { url: string };
    expect(new URL(url, TEST_BASE_URL).pathname).toBe("/mcp/consent");
  });

  it("is shown the consent page again when a stored consent already covers the request", async () => {
    const { server, cookie } = await signedInMember();
    await connect(server, cookie);

    const location = await authorize(server, cookie, {
      scope: "feedbacks:read offline_access",
    });

    expect(location.pathname).toBe("/mcp/consent");
  });

  it("sends an error and no code on prompt=none, even with a stored consent", async () => {
    const { server, cookie } = await signedInMember();
    await connect(server, cookie);

    const location = await authorize(server, cookie, {
      prompt: "none",
      scope: "feedbacks:read offline_access",
    });

    expect(location.origin).toBe("http://localhost:5555");
    expect(location.searchParams.get("error")).toBe("consent_required");
    expect(location.searchParams.has("code")).toBe(false);
  });

  it("sends a refusal on Cancel and stores nothing", async () => {
    const { server, cookie } = await signedInMember();
    const consentPage = await authorize(server, cookie);

    const answer = await answerConsent(server, cookie, consentPage, {
      accept: false,
    });

    const { url } = (await answer.json()) as { url: string };
    expect(new URL(url).searchParams.get("error")).toBe("access_denied");
    expect(server.db.oauthConsent).toEqual([]);
  });

  it("refuses an impersonated session", async () => {
    const { server, cookie } = await signedInMember();
    const consentPage = await authorize(server, cookie);
    for (const session of server.db.session ?? []) {
      session.impersonatedBy = "an-administrator";
    }

    const answer = await answerConsent(server, cookie, consentPage, {
      accept: true,
    });

    expect(answer.status).toBe(403);
    expect(server.db.oauthConsent).toEqual([]);
  });

  it("refuses an altered query", async () => {
    const { server, cookie } = await signedInMember();
    const consentPage = await authorize(server, cookie);
    consentPage.searchParams.set("scope", "projects:write offline_access");

    const answer = await answerConsent(server, cookie, consentPage, {
      accept: true,
    });

    expect(answer.ok).toBe(false);
    expect(server.db.oauthConsent).toEqual([]);
  });
});

const FLOW_COOKIE = /^ff_mcp_org_/;

/** The flow cookies a `Cookie` header holds. */
function flowCookiesOf(cookie: string) {
  return cookie.split("; ").filter((pair) => FLOW_COOKIE.test(pair));
}

/**
 * A signed-in Member of Acme and Globex, whose dashboard is on Acme, at the
 * Organization picker of a flow.
 */
async function memberOfTwoAtThePicker(params: Record<string, string> = {}) {
  const server = createScriptedMcpServer();
  const cookie = await signUp(server);
  const acme = addMembership(server, { organizationName: "Acme" });
  const globex = addMembership(server, {
    organizationName: "Globex",
    role: "member",
  });
  for (const session of server.db.session ?? []) {
    session.activeOrganizationId = acme;
  }
  const pickerPage = await authorize(server, cookie, params);
  return { server, cookie, acme, globex, pickerPage };
}

function activeOrganizationIds(server: { db: Record<string, unknown[]> }) {
  return (server.db.session as { activeOrganizationId?: string }[]).map(
    (session) => session.activeOrganizationId,
  );
}

describe("A Member of several Organizations picks the one the client works in", () => {
  it("is sent to the picker first, and the connection is bound to the Organization picked, not the dashboard's", async () => {
    const { server, cookie, globex, pickerPage } =
      await memberOfTwoAtThePicker();
    expect(pickerPage.pathname).toBe("/mcp/organization");
    expect(pickerPage.searchParams.has("sig")).toBe(true);

    const { consentPage, cookie: withChoice } = await pickAndContinue(
      server,
      cookie,
      pickerPage,
      globex,
    );
    expect(consentPage.pathname).toBe("/mcp/consent");
    expect(activeOrganizationIds(server)).toEqual(["org-acme"]);

    const answer = await answerConsent(server, withChoice, consentPage, {
      accept: true,
    });
    const { url } = (await answer.json()) as { url: string };
    const tokens = (await (await exchangeCode(server, url)).json()) as {
      access_token: string;
    };

    expect(readJwtClaims(tokens.access_token)).toMatchObject({
      organization_id: globex,
    });
    expect(server.db.oauthConsent).toEqual([
      expect.objectContaining({ referenceId: globex }),
    ]);
    expect(activeOrganizationIds(server)).toEqual(["org-acme"]);
  });

  it("keeps the Organization picked when the dashboard switches Organization in another tab", async () => {
    const { server, cookie, acme, globex, pickerPage } =
      await memberOfTwoAtThePicker();
    const { consentPage, cookie: withChoice } = await pickAndContinue(
      server,
      cookie,
      pickerPage,
      acme,
    );
    for (const session of server.db.session ?? []) {
      session.activeOrganizationId = globex;
    }

    await answerConsent(server, withChoice, consentPage, { accept: true });

    expect(server.db.oauthConsent).toEqual([
      expect.objectContaining({ referenceId: acme }),
    ]);
  });

  it("keeps each flow's Organization when two flows run at once in one browser", async () => {
    const { server, cookie, acme, globex, pickerPage } =
      await memberOfTwoAtThePicker();
    const secondVerifier = "a-second-flow-verifier-of-at-least-43-characters";
    const secondPicker = await authorize(server, cookie, {
      code_challenge: codeChallengeOf(secondVerifier),
      state: "state-2",
    });

    const first = await pickAndContinue(server, cookie, pickerPage, acme);
    const second = await pickAndContinue(
      server,
      first.cookie,
      secondPicker,
      globex,
    );
    expect(flowCookiesOf(second.cookie)).toHaveLength(2);

    const firstAnswer = await answerConsent(
      server,
      second.cookie,
      first.consentPage,
      { accept: true },
    );
    const secondAnswer = await answerConsent(
      server,
      second.cookie,
      second.consentPage,
      { accept: true },
    );
    const firstTokens = (await (
      await exchangeCode(
        server,
        ((await firstAnswer.json()) as { url: string }).url,
      )
    ).json()) as { access_token: string };
    const secondTokens = (await (
      await exchangeCode(
        server,
        ((await secondAnswer.json()) as { url: string }).url,
        secondVerifier,
      )
    ).json()) as { access_token: string };

    expect(readJwtClaims(firstTokens.access_token).organization_id).toBe(acme);
    expect(readJwtClaims(secondTokens.access_token).organization_id).toBe(
      globex,
    );
    expect(
      server.db.oauthConsent?.map((consent) => consent.referenceId).sort(),
    ).toEqual([acme, globex].sort());
  });

  it("goes back to the picker from the consent page, and the new choice is the one that counts", async () => {
    const { server, cookie, acme, globex, pickerPage } =
      await memberOfTwoAtThePicker();
    const first = await pickAndContinue(server, cookie, pickerPage, acme);

    // "Change" opens the picker with the consent page's own query.
    const changePage = new URL(
      `/mcp/organization${first.consentPage.search}`,
      TEST_BASE_URL,
    );
    const second = await pickAndContinue(
      server,
      first.cookie,
      changePage,
      globex,
    );
    expect(second.consentPage.pathname).toBe("/mcp/consent");

    await answerConsent(server, second.cookie, second.consentPage, {
      accept: true,
    });

    expect(server.db.oauthConsent).toEqual([
      expect.objectContaining({ referenceId: globex }),
    ]);
  });

  it.each([
    ["accepted", true],
    ["refused", false],
  ])(
    "clears the flow's cookie once the consent is %s",
    async (_case, accept) => {
      const { server, cookie, acme, pickerPage } =
        await memberOfTwoAtThePicker();
      const { consentPage, cookie: withChoice } = await pickAndContinue(
        server,
        cookie,
        pickerPage,
        acme,
      );
      expect(flowCookiesOf(withChoice)).toHaveLength(1);

      const answer = await answerConsent(server, withChoice, consentPage, {
        accept,
      });

      expect(answer.ok).toBe(true);
      expect(flowCookiesOf(updateCookies(withChoice, answer))).toEqual([]);
    },
  );

  it("sets the cookie HTTP-only, Lax, Secure over HTTPS, for 10 minutes", async () => {
    const { server, cookie, acme, pickerPage } = await memberOfTwoAtThePicker();

    const picked = await pickOrganization(server, cookie, pickerPage, acme);

    const [setCookie] = picked.headers.getSetCookie();
    expect(setCookie).toMatch(FLOW_COOKIE);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toMatch(/Secure/i);
    expect(setCookie).toMatch(/Max-Age=600/i);
  });

  it("answers 403 for an Organization the User does not belong to, and sets nothing", async () => {
    const { server, cookie, pickerPage } = await memberOfTwoAtThePicker();

    const picked = await pickOrganization(
      server,
      cookie,
      pickerPage,
      "org-initech",
    );

    expect(picked.status).toBe(403);
    expect(picked.headers.getSetCookie()).toEqual([]);
  });

  it("answers 403 to a request from another origin", async () => {
    const { server, cookie, acme, pickerPage } = await memberOfTwoAtThePicker();

    const picked = await pickOrganization(server, cookie, pickerPage, acme, {
      origin: "https://elsewhere.test",
    });

    expect(picked.status).toBe(403);
    expect(picked.headers.getSetCookie()).toEqual([]);
  });

  it("refuses an altered query", async () => {
    const { server, cookie, acme, pickerPage } = await memberOfTwoAtThePicker();
    pickerPage.searchParams.set(
      "code_challenge",
      codeChallengeOf("x".repeat(43)),
    );

    const picked = await pickOrganization(server, cookie, pickerPage, acme);

    expect(picked.ok).toBe(false);
    expect(picked.headers.getSetCookie()).toEqual([]);
  });

  it("stays on the picker when the flow is continued with nothing picked", async () => {
    const { server, cookie, pickerPage } = await memberOfTwoAtThePicker();

    const next = await continueAfterPicking(server, cookie, pickerPage);

    expect(next.pathname).toBe("/mcp/organization");
  });

  it("refuses a forged cookie at the consent, and stores no consent", async () => {
    const { server, cookie, acme, pickerPage } = await memberOfTwoAtThePicker();
    const { consentPage, cookie: withChoice } = await pickAndContinue(
      server,
      cookie,
      pickerPage,
      acme,
    );
    const forged = withChoice.replace(
      /(ff_mcp_org_[^=]+)=[^;]+/,
      "$1=org-initech",
    );

    const answer = await answerConsent(server, forged, consentPage, {
      accept: true,
    });

    expect(answer.status).toBe(400);
    expect(server.db.oauthConsent).toEqual([]);
  });

  it("refuses a consent with no choice at all, and stores no consent", async () => {
    const { server, cookie, acme, pickerPage } = await memberOfTwoAtThePicker();
    const { consentPage } = await pickAndContinue(
      server,
      cookie,
      pickerPage,
      acme,
    );

    const answer = await answerConsent(server, cookie, consentPage, {
      accept: true,
    });

    expect(answer.status).toBe(400);
    expect(server.db.oauthConsent).toEqual([]);
  });

  it("sends an error and no code on prompt=none", async () => {
    const { pickerPage } = await memberOfTwoAtThePicker({ prompt: "none" });

    expect(pickerPage.origin).toBe("http://localhost:5555");
    expect(pickerPage.searchParams.get("error")).toBe("interaction_required");
    expect(pickerPage.searchParams.has("code")).toBe(false);
  });
});

describe("A User with no Organization", () => {
  it("is sent to the picker, and stays there when continuing by hand", async () => {
    const server = createScriptedMcpServer();
    const cookie = await signUp(server);

    const pickerPage = await authorize(server, cookie);
    expect(pickerPage.pathname).toBe("/mcp/organization");

    const next = await continueAfterPicking(server, cookie, pickerPage);
    expect(next.pathname).toBe("/mcp/organization");
  });
});

describe("A Member of one Organization", () => {
  it("never sees the picker, and gets no flow cookie", async () => {
    const { server, cookie } = await signedInMember();

    const consentPage = await authorize(server, cookie);
    const answer = await answerConsent(server, cookie, consentPage, {
      accept: true,
    });

    expect(consentPage.pathname).toBe("/mcp/consent");
    expect(
      answer.headers
        .getSetCookie()
        .filter(
          (header) => FLOW_COOKIE.test(header) && !/Max-Age=0/i.test(header),
        ),
    ).toEqual([]);
  });
});

/** What the login form posts in a flow: the credentials and the page's query. */
async function signInDuringFlow(
  server: ReturnType<typeof createScriptedMcpServer>,
  loginPage: URL,
  cookie = "",
) {
  return server.fetch(`${TEST_BASE_URL}/api/auth/sign-in/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: TEST_BASE_URL,
      cookie,
    },
    body: JSON.stringify({
      email: "alex@acme.test",
      password: "a-long-password",
      oauth_query: loginPage.search.slice(1),
    }),
  });
}

describe("A signed-out Member signs in during a flow", () => {
  it("is sent to the sign-in page, then on to the consent page, and connects", async () => {
    const server = createScriptedMcpServer();
    await signUp(server);
    addMembership(server);

    const loginPage = await authorize(server, "");
    expect(loginPage.pathname).toBe("/login");
    expect(loginPage.searchParams.has("sig")).toBe(true);

    const signIn = await signInDuringFlow(server, loginPage);
    expect(signIn.status).toBe(200);
    const cookie = signIn.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    const { redirect, url } = (await signIn.json()) as {
      redirect: boolean;
      url: string;
    };
    expect(redirect).toBe(true);
    const consentPage = new URL(url, TEST_BASE_URL);
    expect(consentPage.pathname).toBe("/mcp/consent");

    const answer = await answerConsent(server, cookie, consentPage, {
      accept: true,
    });
    const { url: callback } = (await answer.json()) as { url: string };
    const tokens = await exchangeCode(server, callback);
    expect(tokens.status).toBe(200);
  });

  it("is refused with an altered query, and gets no session", async () => {
    const server = createScriptedMcpServer();
    await signUp(server);
    addMembership(server);
    const loginPage = await authorize(server, "");
    loginPage.searchParams.set("scope", "projects:write offline_access");

    const signIn = await signInDuringFlow(server, loginPage);

    expect(signIn.status).toBe(400);
    expect(signIn.headers.getSetCookie()).toEqual([]);
  });

  it("signs in as usual with no query, and is sent nowhere", async () => {
    const server = createScriptedMcpServer();
    await signUp(server);

    const signIn = await server.fetch(
      `${TEST_BASE_URL}/api/auth/sign-in/email`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: TEST_BASE_URL },
        body: JSON.stringify({
          email: "alex@acme.test",
          password: "a-long-password",
        }),
      },
    );

    expect(signIn.status).toBe(200);
    expect(await signIn.json()).toMatchObject({ redirect: false });
  });
});

describe("The tokens of an MCP connection", () => {
  it("answers invalid_grant, not 500, when the Member left before the code was exchanged", async () => {
    const { server, cookie } = await signedInMember();
    const consentPage = await authorize(server, cookie);
    const answer = await answerConsent(server, cookie, consentPage, {
      accept: true,
    });
    const { url } = (await answer.json()) as { url: string };
    server.db.member = [];

    const response = await exchangeCode(server, url);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "invalid_grant" });
  });

  it("refuses the refresh of a banned User, and lets the same refresh token through once the ban has ended", async () => {
    const { server, cookie } = await signedInMember();
    const tokens = await connect(server, cookie);
    const [user] = server.db.user ?? [];
    if (!user) throw new Error("No User");

    user.banned = true;
    const refused = await refresh(server, tokens.refresh_token);
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ error: "invalid_grant" });

    user.banExpires = new Date(Date.now() - 1000);
    expect((await refresh(server, tokens.refresh_token)).status).toBe(200);
  });

  it("rotates the refresh token, and the new one lasts 30 days from the refresh", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-01T00:00:00Z"));
      const { server, cookie } = await signedInMember();
      const first = await connect(server, cookie);

      vi.setSystemTime(new Date("2026-12-20T00:00:00Z"));
      const response = await refresh(server, first.refresh_token);

      expect(response.status).toBe(200);
      const second = (await response.json()) as { refresh_token: string };
      expect(second.refresh_token).not.toBe(first.refresh_token);
      const live = (server.db.oauthRefreshToken ?? []).filter(
        (row) => !row.revoked,
      );
      expect(live).toHaveLength(1);
      expect(live[0]?.expiresAt).toEqual(new Date("2027-01-19T00:00:00Z"));
    } finally {
      vi.useRealTimers();
    }
  });
});
