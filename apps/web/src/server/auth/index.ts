import "server-only";

import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { prisma } from "@workspace/db";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { admin, lastLoginMethod } from "better-auth/plugins";
import { after } from "next/server";
import { databaseHooks } from "./config/database-hooks";
import { emailAndPassword } from "./config/email-and-password";
import { emailVerification } from "./config/email-verification";
import { readSocialProviders } from "./config/social-providers";
import { readMcpSignInFromEnv } from "./mcp-sign-in";
import { customSessionPlugin } from "./plugins/custom-session";
import {
  MCP_AUTHORIZATION_SERVER_DISABLED_PATHS,
  mcpAuthorizationServerPlugins,
} from "./plugins/mcp-authorization-server";
import {
  organizationLeavePlugin,
  organizationPlugin,
} from "./plugins/organization";
import { stripePlugin } from "./plugins/stripe";

// Read once: Better Auth is built once per process.
const mcpSignIn = readMcpSignInFromEnv();

export const auth = betterAuth({
  // The issuer of the MCP access tokens and the audience they are checked
  // against are built on it, so it is the one the MCP server announces.
  baseURL: mcpSignIn?.baseUrl,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  trustedOrigins: [
    `https://${process.env.DOMAIN_NAME}`,
    `https://www.${process.env.DOMAIN_NAME}`,
  ],
  disabledPaths: mcpSignIn ? MCP_AUTHORIZATION_SERVER_DISABLED_PATHS : [],
  emailAndPassword,
  emailVerification,
  socialProviders: readSocialProviders(process.env),
  account: {
    encryptOAuthTokens: true,
  },
  databaseHooks,
  // Counts requests to `/api/auth` only. A server-side `auth.api.*` call skips
  // it, so the tRPC procedures making one carry `limitAuthAttempt`.
  rateLimit: {
    enabled: true,
    storage: "database",
    // Keys are matched against the path with the `/api/auth` base path stripped.
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/change-password": { window: 60, max: 3 },
    },
  },
  session: {
    // Explicit 30-day window with a sliding refresh: any request older than
    // updateAge re-stamps the expiry, so active users stay signed in and only
    // genuinely idle sessions lapse. Without these, Better Auth falls back to a
    // 7-day default, which is shorter than we want for a dev tool.
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // refresh expiry at most once per day
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
      strategy: "jwe",
    },
  },
  user: {
    changeEmail: {
      enabled: true,
    },
    deleteUser: {
      enabled: true,
    },
  },
  advanced: {
    ipAddress: {
      ipAddressHeaders: ["x-forwarded-for", "x-real-ip"],
      ipv6Subnet: 64,
    },
    backgroundTasks: {
      handler: (promise) => after(promise),
    },
  },
  plugins: [
    customSessionPlugin,
    admin(),
    organizationPlugin,
    organizationLeavePlugin,
    ...(stripePlugin ? [stripePlugin] : []),
    lastLoginMethod(),
    ...(mcpSignIn
      ? mcpAuthorizationServerPlugins({
          signIn: mcpSignIn,
          fetchClientMetadataResource,
        })
      : []),
    nextCookies(), // must be last plugin of the array
  ],
});
