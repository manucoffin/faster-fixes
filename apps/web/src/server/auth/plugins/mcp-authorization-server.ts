import { cimd } from "@better-auth/cimd";
import { getCurrentAuthEndpointContext } from "@better-auth/core/context";
import { mcp } from "@better-auth/mcp";
import {
  type ClientMetadataResourceFetch,
  getOAuthProviderState,
  verifyOAuthQueryParams,
} from "@better-auth/oauth-provider";
import type { BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  getSessionFromCtx,
  sessionMiddleware,
} from "better-auth/api";
import { jwt } from "better-auth/plugins";
import { z } from "zod";

import { isUserBanned } from "../is-user-banned";
import { MCP_ORGANIZATION_CLAIM } from "../mcp-access-token";
import {
  MCP_FLOW_ORGANIZATION_MAX_AGE_SECONDS,
  mcpFlowOrganizationCookieName,
  readCodeChallenge,
  readPickedOrganizationId,
} from "../mcp-flow-organization";
import { MCP_CONNECTION_SCOPES } from "../mcp-permission-groups";
import type { McpSignIn } from "../mcp-sign-in";

type McpAuthorizationServerOptions = {
  signIn: McpSignIn;
  /**
   * Fetches a client's metadata document. Its address comes from a stranger,
   * so production passes the fetcher of `@better-auth/cimd/node`, which pins
   * a public address and follows no redirect, never a bare `fetch`.
   */
  fetchClientMetadataResource: ClientMetadataResourceFetch;
};

const MCP_CONSENT_PAGE = "/mcp/consent";
const MCP_ORGANIZATION_PAGE = "/mcp/organization";

/**
 * A consent reference no consent row carries: answered on the client's own
 * request, which only reaches it with `prompt=none`, so the provider finds no
 * consent and says `consent_required` rather than issuing a silent code.
 */
const NEVER_MATCHING_REFERENCE = "mcp-consent-required";

type Membership = { organizationId: string; role: string };

/** The current request's context, with the provider's re-entry marker. */
function currentEndpoint() {
  return getCurrentAuthEndpointContext() as ReturnType<
    typeof getCurrentAuthEndpointContext
  > & { authorizeSettings?: unknown };
}

async function listMemberships(userId: string) {
  return currentEndpoint().context.adapter.findMany<Membership>({
    model: "member",
    where: [{ field: "userId", value: userId }],
  });
}

/** The Organization the cookie of the current flow names, unchecked. */
async function readPickedOrganizationIdOfRequest() {
  const state = await getOAuthProviderState();
  return readPickedOrganizationId(new URLSearchParams(state?.query ?? ""), {
    get: (name) => {
      const value = currentEndpoint().getCookie?.(name);
      return value ? { value } : undefined;
    },
  });
}

/**
 * The Organization a flow connects, among the User's memberships: the only
 * one, or the one picked for this flow. The membership is checked here
 * again, which is what guards the unsigned cookie. `null` when there is
 * nothing to vouch for.
 */
async function readFlowOrganizationId(userId: string) {
  const memberships = await listMemberships(userId);
  if (memberships.length === 1) return memberships[0]?.organizationId ?? null;
  const picked = await readPickedOrganizationIdOfRequest();
  return memberships.some((membership) => membership.organizationId === picked)
    ? picked
    : null;
}

async function readConnectedOrganizationId(userId: string) {
  const organizationId = await readFlowOrganizationId(userId);
  if (!organizationId) {
    throw new APIError("BAD_REQUEST", {
      error: "invalid_request",
      error_description: "No Organization was picked for this sign-in.",
    });
  }
  return organizationId;
}

/** The flow cookie's attributes: HTTP-only, `Lax`, `Secure` over HTTPS. */
function flowCookieAttributes(baseUrl: string, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: baseUrl.startsWith("https:"),
    path: "/",
    maxAge,
  } as const;
}

/**
 * The Organization picker's endpoint: keeps the Organization a Member picked
 * for this flow in the flow's cookie, for a request of our own origin, after
 * checking the membership. The picker then continues the flow.
 */
function mcpFlowOrganization() {
  return {
    id: "mcp-flow-organization",
    endpoints: {
      pickMcpOrganization: createAuthEndpoint(
        "/mcp/organization",
        {
          method: "POST",
          body: z.object({
            organizationId: z.string().min(1),
            oauth_query: z.string(),
          }),
          use: [sessionMiddleware],
        },
        async (ctx) => {
          const origin = ctx.request?.headers.get("origin");
          if (origin !== new URL(ctx.context.baseURL).origin) {
            throw new APIError("FORBIDDEN", {
              message: "The request does not come from this site.",
            });
          }
          const { organizationId, oauth_query: query } = ctx.body;
          const codeChallenge = readCodeChallenge(query);
          if (
            !codeChallenge ||
            !(await verifyOAuthQueryParams(query, ctx.context.secret))
          ) {
            throw new APIError("BAD_REQUEST", {
              message:
                "This sign-in has expired. Start again from your client.",
            });
          }
          const memberships = await listMemberships(
            ctx.context.session.user.id,
          );
          if (
            !memberships.some(
              (membership) => membership.organizationId === organizationId,
            )
          ) {
            throw new APIError("FORBIDDEN", {
              message: "You are not a Member of this Organization.",
            });
          }
          ctx.setCookie(
            mcpFlowOrganizationCookieName(codeChallenge),
            organizationId,
            flowCookieAttributes(
              ctx.context.baseURL,
              MCP_FLOW_ORGANIZATION_MAX_AGE_SECONDS,
            ),
          );
          return ctx.json({ organizationId });
        },
      ),
    },
    hooks: {
      after: [
        {
          // Accepted or refused, the consent is answered: the choice is spent.
          matcher: (ctx) => ctx.path === "/oauth2/consent",
          handler: createAuthMiddleware(async (ctx) => {
            const query = (ctx.body as { oauth_query?: unknown } | undefined)
              ?.oauth_query;
            const codeChallenge =
              typeof query === "string" ? readCodeChallenge(query) : null;
            if (!codeChallenge) return;
            ctx.setCookie(
              mcpFlowOrganizationCookieName(codeChallenge),
              "",
              flowCookieAttributes(ctx.context.baseURL, 0),
            );
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}

/**
 * The rules of ours around the provider's endpoints (ADR-0042): the consent
 * page shows at every sign-in, and an impersonated session authorizes nothing.
 */
function mcpConsentRules() {
  return {
    id: "mcp-consent-rules",
    hooks: {
      before: [
        {
          matcher: (ctx) => ctx.path === "/oauth2/authorize",
          handler: createAuthMiddleware(async (ctx) => {
            // The provider's own re-entry: forcing consent here would loop.
            if ((ctx as { authorizeSettings?: unknown }).authorizeSettings) {
              return;
            }
            const prompt =
              typeof ctx.query?.prompt === "string" ? ctx.query.prompt : "";
            const prompts = prompt.split(" ").filter(Boolean);
            // `none` cannot take `consent`: the reference answers it instead.
            if (prompts.includes("consent") || prompts.includes("none")) {
              return;
            }
            return {
              context: {
                query: {
                  ...ctx.query,
                  prompt: [...prompts, "consent"].join(" "),
                },
              },
            };
          }),
        },
        {
          matcher: (ctx) => ctx.path === "/oauth2/consent",
          handler: createAuthMiddleware(async (ctx) => {
            const body = ctx.body as { accept?: unknown } | undefined;
            if (body?.accept !== true) return;
            const session = await getSessionFromCtx(ctx);
            // No access may outlive an impersonation.
            if (session?.session.impersonatedBy) {
              throw new APIError("FORBIDDEN", {
                error: "access_denied",
                error_description:
                  "An impersonated session cannot authorize a client.",
              });
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}

/**
 * Better Auth as the authorization server of the MCP server (ADR-0042): the
 * `jwt` plugin signs the access tokens, `mcp` is the OAuth provider and the
 * protected resource, and `cimd` registers a client by its Client ID Metadata
 * Document only, with no registration endpoint.
 */
export function mcpAuthorizationServerPlugins({
  signIn,
  fetchClientMetadataResource,
}: McpAuthorizationServerOptions) {
  return [
    jwt({ disableSettingJwtHeader: true }),
    mcpConsentRules(),
    mcpFlowOrganization(),
    mcp({
      loginPage: "/login",
      consentPage: MCP_CONSENT_PAGE,
      resource: signIn.resource,
      scopes: ["offline_access", ...MCP_CONNECTION_SCOPES],
      resources: [
        {
          identifier: signIn.resource,
          name: "Faster Fixes MCP server",
          // Without `offline_access` here a refresh neither rotates the token
          // nor restarts its 30 days.
          allowedScopes: [...MCP_CONNECTION_SCOPES, "offline_access"],
        },
      ],
      // The configuration is the source of truth: a row left by an earlier
      // configuration is replaced at start.
      resourceSeedMode: "overwrite",
      postLogin: {
        // The Organization picker, before the consent page, at every sign-in
        // of a Member of several Organizations. A User of none stays there,
        // and so does a Member of several who continues with nothing picked.
        page: MCP_ORGANIZATION_PAGE,
        shouldRedirect: async ({ user, isContinuation }) => {
          const memberships = await listMemberships(user.id);
          if (memberships.length === 1) return false;
          if (memberships.length === 0 || !isContinuation) return true;
          return (await readFlowOrganizationId(user.id)) === null;
        },
        consentReferenceId: async ({ user }) => {
          const endpoint = currentEndpoint();
          if (
            endpoint.path === "/oauth2/authorize" &&
            endpoint.authorizeSettings === undefined
          ) {
            return NEVER_MATCHING_REFERENCE;
          }
          return readConnectedOrganizationId(user.id);
        },
      },
      customAccessTokenClaims: async ({ user, referenceId }) => {
        const memberships = user ? await listMemberships(user.id) : [];
        if (
          !referenceId ||
          !memberships.some(
            (membership) => membership.organizationId === referenceId,
          )
        ) {
          // An `APIError`, not an `Error`, or the token endpoint answers `500`.
          throw new APIError("BAD_REQUEST", {
            error: "invalid_grant",
            error_description:
              "The User is no longer a Member of the Organization.",
          });
        }
        if (
          user &&
          isUserBanned(
            { banned: user.banned, banExpires: user.banExpires },
            new Date(),
          )
        ) {
          throw new APIError("BAD_REQUEST", {
            error: "invalid_grant",
            error_description: "The User is banned.",
          });
        }
        return { [MCP_ORGANIZATION_CLAIM]: referenceId };
      },
    }),
    cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
  ];
}

/**
 * The `jwt` plugin's own `/token` path hands a session's JWT to the browser:
 * nothing here needs it, so it is not served.
 */
export const MCP_AUTHORIZATION_SERVER_DISABLED_PATHS = ["/token"];
