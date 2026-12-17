import { cimd } from "@better-auth/cimd";
import { getCurrentAuthEndpointContext } from "@better-auth/core/context";
import { mcp } from "@better-auth/mcp";
import type { ClientMetadataResourceFetch } from "@better-auth/oauth-provider";
import type { BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { jwt } from "better-auth/plugins";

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

/** The claim of an access token that names the Organization of its connection. */
const MCP_ORGANIZATION_CLAIM = "organization_id";

const MCP_CONSENT_PAGE = "/mcp/consent";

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

/**
 * The Organization a flow connects. A Member of one Organization connects
 * that one; picking among several comes with the picker, so until then a
 * Member of several, or of none, is refused.
 */
async function readConnectedOrganizationId(userId: string) {
  const memberships = await listMemberships(userId);
  const [only] = memberships;
  if (memberships.length !== 1 || !only) {
    throw new APIError("BAD_REQUEST", {
      error: "invalid_request",
      error_description:
        memberships.length === 0
          ? "The User belongs to no Organization."
          : "The User belongs to several Organizations.",
    });
  }
  return only.organizationId;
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
        // The Organization picker, which a Member of several reaches once it
        // exists. Until then nobody is sent there.
        page: "/mcp/organization",
        shouldRedirect: () => false,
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
