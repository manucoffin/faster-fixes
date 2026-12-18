import pluginEslintComments from "@eslint-community/eslint-plugin-eslint-comments";
import pluginNext from "@next/eslint-plugin-next";
import pluginReact from "eslint-plugin-react";
import pluginReactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

import { config as baseConfig } from "./base.js";
import { componentShapeConfig } from "./component-shape.js";
import { localRulesPlugin } from "./local-rules/index.js";
import { withBinarySeverity } from "./severity.js";

// Both options are the repo convention, not opt-in extras: a schema const is
// PascalCase (`CreateInvoiceSchema`) and its input type is singular
// (`CreateInvoiceInput`). Wiring them is what makes a plural `Inputs` alias
// report instead of silently passing.
const schemaConventionOptions = {
  requirePascalCaseSchema: true,
  requireSingularInput: true,
};

// The specifiers a schema may import besides Zod, another `*.schema` file and
// the generated Prisma enums. The rule is an allowlist, so this list is the
// whole of the exception surface: a new server-only import in a schema is
// rejected until somebody adds it here and a reviewer reads the reason.
//
// Each entry is a module that is pure by construction, reviewed like the
// server folder deep-import exemptions below.
const schemaPurityOptions = {
  allowImportPatterns: [
    // The status vocabulary of the feedback domain, read through that domain's
    // barrel, which is the only sanctioned cross-domain specifier. The enum is
    // Zod and string literals; the barrel's other export is a pure formatter.
    "^@/app/_domains/feedback$",
    // A pure string helper: the domain schema normalises a host name inside a
    // `transform`, and the helper has no import of its own.
    "/_domains/project/_helpers/normalize-domain$",
    // The Comment visibility enum and body limit: the module imports nothing
    // but `zod`.
    "/_domains/feedback/_helpers/comment-visibility$",
    // The Priority vocabulary and its translation to the stored number: the
    // module imports nothing but `zod`.
    "/_domains/feedback/_helpers/feedback-priority$",
    // The due date's calendar-day schema and its translation to the stored
    // value: the module imports nothing but `zod`.
    "/_domains/feedback/_helpers/feedback-due-date$",
    // The Label palette, the name rule and the limits: the module imports
    // nothing but `zod`.
    "/_domains/feedback/_helpers/feedback-label$",
    // The Webhook event type catalogue (a Zod enum) and the webhook limits (bare
    // constants): neither module imports anything but `zod`.
    "/_domains/webhooks/_helpers/(webhook-event-type|webhook-limits)$",
    // The plan and status vocabulary of the subscription domain, read through
    // that domain's barrel, which is the only sanctioned cross-domain
    // specifier. The values are enums; the barrel's other exports are client
    // safe.
    "^@/app/_domains/subscription$",
  ],
};

// The Next.js special files, whose name and shape the framework owns: each one
// is reached by its path and read through its default export. Two rules read
// the list, so it is written once: the default export rule cannot ask them for
// a named export, and the client suffix rule cannot ask one that carries a
// `'use client'` directive for a `.client.tsx` name.
//
// `route.ts`, `proxy.ts`, `instrumentation.ts` and `mdx-components.tsx` are not
// here: the framework reads named exports from them, so they meet both
// conventions as they are.
const nextSpecialFilenames = [
  "apple-icon",
  "default",
  "error",
  "forbidden",
  "global-error",
  "icon",
  "layout",
  "loading",
  "manifest",
  "not-found",
  "opengraph-image",
  "page",
  "robots",
  "sitemap",
  "template",
  "twitter-image",
  "unauthorized",
];

// Anchored on the whole basename, under the app folder: a feature file whose
// name merely ends in one of those words (`edit-page.tsx`, `form-error.tsx`) is
// an ordinary module and is not spared.
const nextSpecialFilePattern = `/app/(?:.*/)?(?:${nextSpecialFilenames.join(
  "|",
)})\\.tsx?$`;

const useClientSuffixOptions = {
  ignorePathPatterns: [nextSpecialFilePattern],
};

const noDefaultExportOptions = {
  ignorePathPatterns: [nextSpecialFilePattern],
};

// The service naming vocabulary, in one place because two rules read it: the
// verb prefix rule below, and the read-never-writes rule that holds a read verb
// to its promise.
//
// The read verbs are a closed set (ADR-0011): "a verb outside this list means a
// possible write" is the signal the whole convention rests on, so extending it
// is not a config change, it is an ADR change. The write verbs are open, which
// is exactly why they are listed here: coining a domain verb for a distinct
// domain transition is a one-line, reviewed addition, and the rule's report
// says so. The list is the vocabulary the tree uses today.
//
// The exempt suffixes name the `_services/` modules that are not operations (an
// SDK client factory, an error class, a token cipher, a cookie reader, the
// GitHub App factory). Naming one `get-…` would lie about what it is.
const serviceVerbOptions = {
  readVerbs: ["count", "find", "get", "has", "is", "list", "search"],
  writeVerbs: [
    "accept",
    "add",
    "apply",
    "cancel",
    "charge",
    "claim",
    "complete",
    "confirm",
    "converge",
    "create",
    "decline",
    "delete",
    "disable",
    "disconnect",
    "dismiss",
    "enable",
    "end",
    "expire",
    "handle",
    "impersonate",
    "leave",
    "link",
    "move",
    "notify",
    "open",
    "publish",
    "purge",
    "refresh",
    "regenerate",
    "register",
    "redeliver",
    "reject",
    "request",
    "require",
    "remove",
    "reset",
    "resend",
    "replace",
    "restore",
    "resume",
    "revoke",
    "rotate",
    "run",
    "select",
    "send",
    "sign",
    "stop",
    "submit",
    "sync",
    "toggle",
    "unlink",
    "update",
    "upgrade",
    "upsert",
  ],
  exemptSuffixes: [
    "access",
    "app",
    "client",
    "cookie",
    "crypto",
    "error",
    "errors",
    "registration",
  ],
};

// The sanctioned exceptions to the client/server boundary: a client module may
// import a runtime value from these server folder modules and no others. Empty
// on purpose. A module of the server folder that a client may call is a module
// that does not belong there (the folder admits wiring and server-only
// cross-cutting abstractions only), so the first answer is to move the value
// to `src/utils/` or `src/lib/`, as the public asset URL builder was. An entry
// here is reviewed like the server folder deep-import exemptions below.
const clientServerImportOptions = {
  allowImportPatterns: [],
};

const rawTailwindColorOptions = {
  // Allow explicit palette classes for charting or third-party styling edge-cases.
  allowPatterns: [
    "^fill-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3}$",
  ],
  // The home page and feature page illustrations only: drawn mock screens keep
  // fixed colours on purpose, independently of the theme.
  ignorePathPatterns: [
    "/\\(home\\)/_features/hero/hero-flow-[^/]+\\.tsx$",
    "/\\(home\\)/_features/how-it-works/flow-animations\\.tsx$",
    "/\\(home\\)/_features/before-after-section\\.tsx$",
    "/\\(home\\)/_features/problem/problem-chat-animation\\.client\\.tsx$",
    "/\\(home\\)/_features/context/context-illustrations\\.tsx$",
    "/features/website-annotation/_components/illustrations/[^/]+\\.tsx$",
    "/features/actionable-bug-reports/_components/illustrations/[^/]+\\.tsx$",
    "/features/narrated-recording/_components/illustrations/[^/]+\\.tsx$",
    "/features/_components/typed-never-captured-animation\\.tsx$",
  ],
};

// The layer import table, read by `local/no-cross-layer-import` as its rule
// options. One rule with a table rather than several blocks of the core
// restricted-imports rule: flat config replaces rather than merges two blocks
// of the same core rule matching one file, so the second restriction written
// that way would silently delete the first.
//
// A row is a source path pattern, the specifiers that source may not import,
// the message an agent gets, and an allowlist of sanctioned specifiers. Rows
// are read in order and the first match reports, so the narrow rows come
// first and own the message. `runtimeOnly` marks the rows that are about what
// reaches a runtime: a type import is erased, so it does not cross those
// boundaries.
//
// Every pattern is a regular expression over the posix path or the specifier,
// which is how the other rules of this package match paths.
//
// The rows fall into two halves. The first seven scope themselves to one bucket
// and say what that bucket is for: a barrel publishes capabilities, a router is
// transport, a helper is pure, a service is transport-agnostic, the root
// buckets are domain-agnostic, the infrastructure folders are imported by the
// app tree rather than importing it, and the API v2 app stays free of Next.js.
// The last four watch the whole source
// tree for a specifier that belongs to one layer only. The bucket rows come
// first so that a file inside a bucket gets the message written for it.
const layerImportRows = [
  {
    name: "a domain barrel exports capabilities, not server implementations",
    sourcePathPattern: "/src/app/_domains/[^/]+/index\\.ts$",
    forbiddenPatterns: ["/_services/", "(^|/)trpc-router$"],
    // A type-only re-export from `_services/` is the sanctioned way to publish
    // a service's output type, so this row judges runtime edges only.
    runtimeOnly: true,
    message:
      "A domain barrel exposes UI, schemas, types and pure helpers (ADR-0010). A service is called by its own domain's server side through its deep path, a router is mounted on the root router, and a service's output type is published as a type-only re-export.",
  },
  {
    name: "a tRPC router is thin transport, not a query",
    sourcePathPattern: "(^|/)trpc-router\\.ts$",
    forbiddenPatterns: ["^@workspace/db(/|$)", "^@prisma/client(/|$)"],
    message:
      "A tRPC router validates input and calls a service (ADR-0011). Move the Prisma query into a `_services/` module of the same scope and call it from the procedure.",
  },
  {
    name: "a helper is pure",
    sourcePathPattern: "(^|/)_helpers/",
    // The eight modules that build a response or a request rather than doing
    // IO. `_helpers/` purity is about IO, and `NextResponse.json(…)` is a value
    // constructor, so each of these is a pure function that happens to name a
    // framework type. Named file by file so the exception cannot grow into a
    // pattern.
    //
    // The five mappers are the scope-local error responses of the published
    // APIs: the widget, agent, review and Feedback page contracts are bodies that clients
    // already parse, so they are written once per scope rather than per route
    // (ADR-0012). The three test-double modules build a `NextRequest` fixture
    // and nothing under `src/` imports them at runtime.
    exemptPathPatterns: [
      "/src/app/api/v1/agent/_helpers/agent-error\\.ts$",
      "/src/app/api/v1/agent/_helpers/is-auth-failure\\.ts$",
      "/src/app/api/v1/agent/_helpers/agent-api-test-doubles\\.ts$",
      "/src/app/api/v1/feedback/_helpers/widget-error-response\\.ts$",
      "/src/app/api/v1/feedback/_helpers/widget-api-test-doubles\\.ts$",
      "/src/app/api/v1/review/_helpers/review-error\\.ts$",
      "/src/app/api/v1/review/_helpers/review-api-test-doubles\\.ts$",
      "/src/app/api/v1/feedback-link/_helpers/feedback-link-error\\.ts$",
    ],
    forbiddenPatterns: [
      "^@workspace/db(/|$)",
      "^@prisma/client(/|$)",
      "^next(/|$)",
      "^react(-dom)?(/|$)",
    ],
    message:
      "`_helpers/` holds pure behavioral functions: no IO, no JSX, no React state (ADR-0011). A function that queries the database or reads the request is a service and belongs in `_services/`; UI belongs in `_components/` or a feature.",
  },
  {
    name: "a service is transport-agnostic",
    // `require-agent-auth.ts` is the one sanctioned exception, recorded in the
    // backend standard: it returns `AuthenticatedAgentToken | NextResponse`
    // because its 401, 403 and 429 carry headers and body fields no
    // `DomainError` can express, and it does IO, so it is a transport guard by
    // design. It is not a precedent: no other service may return a `Response`.
    sourcePathPattern: "(^|/)_services/",
    exemptPathPatterns: [
      "/src/app/api/v1/agent/_services/require-agent-auth\\.ts$",
    ],
    forbiddenPatterns: ["^next/(server|headers|navigation)$"],
    // A service typed against `NextRequest` still takes plain named values at
    // runtime; it is the call into the request that binds it to a transport.
    runtimeOnly: true,
    message:
      "A service is transport-agnostic: it takes plain named values and never reaches for the request or the response itself (ADR-0011). Let the route or the procedure read `next/headers` and pass what the service needs by name, and throw a `DomainError` rather than returning a response.",
  },
  {
    name: "the root buckets are domain-agnostic",
    sourcePathPattern: "/src/app/_(components|providers|constants)/",
    forbiddenPatterns: ["^@/app/_domains(/|$)"],
    message:
      "Root `_components/`, `_providers/` and `_constants/` are domain-agnostic and slated for extraction into shared packages (ADR-0010), so they carry no domain knowledge. Move this module into the domain it reads, or into the route scope that uses it.",
  },
  {
    name: "the shared infrastructure folders do not reach into the app tree",
    sourcePathPattern: "/src/(lib|utils)/",
    forbiddenPatterns: ["^@/app(/|$)"],
    message:
      "`src/lib/` and `src/utils/` are infrastructure adapters and pure utilities that the app tree imports, never the other way round (ADR-0011). Move the app-specific part into the scope that needs it, or pass it in as a parameter.",
  },
  {
    name: "the API v2 app stays movable",
    // The Hono app's own code: routes, middlewares, schemas. The services it
    // calls sit outside this folder and outside this row (ADR-0036).
    sourcePathPattern: "/src/server/api-v2/",
    forbiddenPatterns: ["^next(/|$)", "^@next/"],
    message:
      "The API v2 app is a Hono app that must stay movable out of Next.js (ADR-0036), so its routes, middlewares and schemas import nothing from `next/*`. Read the request through the Hono context, answer with `c.json(...)`, and leave any Next.js call to a service the route calls.",
  },
  {
    name: "`TRPCError` is transport, not domain",
    sourcePathPattern: "/src/",
    exemptPathPatterns: ["/src/server/trpc/", "(^|/)trpc-router\\.ts$"],
    forbiddenPatterns: ["^@trpc/server$"],
    message:
      "`TRPCError` belongs to the transport layer: a router or `src/server/trpc/` (ADR-0012). A service throws a `DomainError` subclass and the tRPC error mapper turns it into a `TRPCError`; a client branches on `error.data.code`.",
  },
  {
    name: "database access lives in a services folder or the server folder",
    sourcePathPattern: "/src/",
    exemptPathPatterns: ["/_services/", "/src/server/"],
    forbiddenPatterns: ["^@workspace/db(/|$)", "^@prisma/client(/|$)"],
    // A row about the runtime edge: a Prisma row type names no connection.
    runtimeOnly: true,
    message:
      "Database access lives in a `_services/` module or in `src/server/` (ADR-0011). Call a service from here rather than importing the Prisma client.",
  },
  {
    name: "the database package has public entry points",
    sourcePathPattern: "/src/",
    // Anything inside the package that is not one of its entry points: the
    // package declares no `exports` map, so this row is what closes the leak
    // ADR-0013 records. `@workspace/db` is the client instance,
    // `@workspace/db/types` the Prisma row and input types, and
    // `generated/prisma/enums` the generated enum vocabulary a schema may
    // import, which the schema purity rule names too.
    forbiddenPatterns: ["^@workspace/db/(?!types$|generated/prisma/enums$)"],
    message:
      "The database package is imported through its public entry points (ADR-0013): `@workspace/db` for the client instance, `@workspace/db/types` for Prisma row and input types, `@workspace/db/generated/prisma/enums` for the generated enums. Everything else inside the package is private to it.",
  },
  {
    name: "the replayer runs in the player document only",
    sourcePathPattern: "/src/",
    // The player document's script, bundled on its own by
    // `pnpm build:recording-player` and never by Next.js.
    exemptPathPatterns: [
      "/src/app/recording-player/_features/play-recording\\.ts$",
    ],
    forbiddenPatterns: ["^@rrweb/replay(/|$)"],
    message:
      "A Recording plays in the player document, framed by the dashboard under its own Content Security Policy (ADR-0023); the replayer is never mounted in a page of the app. Drive the player document through the protocol in `_domains/feedback/_helpers/recording-player-protocol.ts`.",
  },
];

// The server folder holds wiring and cross-cutting abstractions only, so it
// never reaches into the app tree by deep path. A domain is imported through
// its barrel; everything else below is a reviewed exception, named file by
// file so it cannot grow into a pattern.
const serverDeepImportExemptions = [
  // Composition: the root router mounts the domain and route-group routers,
  // which a barrel never exports.
  "**/src/server/trpc/routers/_app.ts",
  // Composition: the Better Auth database hooks call the Organization slug
  // service on sign-up, pick the Organization a new session opens on, and
  // rewrite a deleted User's name copies on Comments and Activity entries.
  "**/src/server/auth/config/database-hooks.ts",
  // Composition: the Better Auth Organization hooks close the Organization's
  // pending Testimonial request before it is deleted, and end a departing
  // Member's MCP connections there.
  "**/src/server/auth/plugins/organization.tsx",
  // Composition: Payload version 2 publishes the Feedback and the Comment
  // through the API's own reads and serializers, so the resources and the
  // payload cannot drift.
  "**/src/server/api-v2/get-published-api-feedback.ts",
  "**/src/server/api-v2/get-published-api-comment.ts",
  // Composition: an API v2 route calls the domain service it publishes, which
  // a barrel never exports (ADR-0036: thin handlers over shared services).
  "**/src/server/api-v2/routes/get-feedback-route.ts",
  "**/src/server/api-v2/routes/list-feedbacks-route.ts",
  "**/src/server/api-v2/routes/create-feedback-batch-route.ts",
  "**/src/server/api-v2/routes/create-feedback-route.ts",
  "**/src/server/api-v2/routes/get-organization-route.ts",
  "**/src/server/api-v2/routes/list-videos-route.ts",
  "**/src/server/api-v2/routes/get-video-route.ts",
  "**/src/server/api-v2/routes/update-feedback-route.ts",
  "**/src/server/api-v2/routes/list-comments-route.ts",
  "**/src/server/api-v2/routes/list-activity-route.ts",
  "**/src/server/api-v2/routes/get-comment-route.ts",
  "**/src/server/api-v2/routes/create-comment-route.ts",
  "**/src/server/api-v2/routes/update-comment-route.ts",
  "**/src/server/api-v2/routes/delete-comment-route.ts",
  "**/src/server/api-v2/routes/create-attachment-route.ts",
  "**/src/server/api-v2/routes/complete-attachment-route.ts",
  "**/src/server/api-v2/routes/get-attachment-route.ts",
  "**/src/server/api-v2/routes/delete-attachment-route.ts",
  "**/src/server/api-v2/routes/list-projects-route.ts",
  "**/src/server/api-v2/routes/get-project-route.ts",
  "**/src/server/api-v2/routes/create-project-route.ts",
  "**/src/server/api-v2/routes/update-project-route.ts",
  "**/src/server/api-v2/routes/delete-project-route.ts",
  "**/src/server/api-v2/routes/delete-reviewer-route.ts",
  "**/src/server/api-v2/routes/list-reviewers-route.ts",
  "**/src/server/api-v2/routes/get-reviewer-route.ts",
  "**/src/server/api-v2/routes/list-members-route.ts",
  "**/src/server/api-v2/routes/create-reviewer-route.ts",
  "**/src/server/api-v2/routes/update-reviewer-route.ts",
  "**/src/server/api-v2/routes/create-reviewer-link-route.ts",
  "**/src/server/api-v2/routes/create-reviewer-invite-route.ts",
  "**/src/server/api-v2/routes/list-labels-route.ts",
  "**/src/server/api-v2/routes/get-label-route.ts",
  "**/src/server/api-v2/routes/create-label-route.ts",
  "**/src/server/api-v2/routes/update-label-route.ts",
  "**/src/server/api-v2/routes/delete-label-route.ts",
  "**/src/server/api-v2/routes/list-webhook-endpoints-route.ts",
  "**/src/server/api-v2/routes/get-webhook-endpoint-route.ts",
  "**/src/server/api-v2/routes/create-webhook-endpoint-route.ts",
  "**/src/server/api-v2/routes/update-webhook-endpoint-route.ts",
  "**/src/server/api-v2/routes/delete-webhook-endpoint-route.ts",
  "**/src/server/api-v2/routes/get-webhook-signing-secret-route.ts",
  "**/src/server/api-v2/routes/rotate-webhook-signing-secret-route.ts",
  "**/src/server/api-v2/routes/expire-previous-webhook-signing-secret-route.ts",
  "**/src/server/api-v2/routes/list-webhook-deliveries-route.ts",
  "**/src/server/api-v2/routes/get-webhook-delivery-route.ts",
  "**/src/server/api-v2/routes/send-webhook-test-event-route.ts",
  "**/src/server/api-v2/routes/redeliver-webhook-delivery-route.ts",
  // Fixture, not production coupling: the mapping test names a real
  // second-level domain error so the assertion holds for a shipped subclass.
  "**/src/server/trpc/domain-error-mapping.test.ts",
];

const serverDeepImportMessage =
  "The server folder holds wiring and cross-cutting abstractions only. Import a domain through its barrel (`@/app/_domains/<domain>`) rather than reaching into the app tree.";

// Two groups rather than one: these globs follow gitignore semantics, where a
// negation cannot re-include a path whose parent the group already excluded.
// So the domains are carved out of the first group and their insides are
// forbidden by the second.
//
// Each group carries the relative spelling of its own alias patterns: the core
// rule matches the specifier string, so `../../app/_domains/<d>/<file>` would
// otherwise walk out of the server folder past a lock written for `@/app/…`.
const serverDeepImportPatterns = [
  {
    group: [
      "@/app/*/**",
      "!@/app/_domains/**",
      "../**/app/*/**",
      "!../**/app/_domains/**",
    ],
    message: serverDeepImportMessage,
  },
  {
    // `@/app/_domains/<domain>` is the barrel and stays allowed; anything below
    // it does not.
    group: ["@/app/_domains/*/**", "../**/app/_domains/*/**"],
    message: serverDeepImportMessage,
  },
];

// The rules a file may not switch off from the inside (ADR-0015): the
// client/server import rules, the cross-domain import rule, the server folder
// lock and the server action suffix rule. Each one draws a boundary between
// layers, so the module on one side of it is the last place that should get to
// decide the boundary does not apply. An exception to one of them is a named
// entry in this file, reviewed like the server folder deep-import exemptions
// above; the rule's report is not the place to argue for it.
//
// A naming, schema or colour rule is absent on purpose: a genuine one-off there
// is a disable comment with a reason, which a reviewer reads in the diff.
//
// A blanket `/* eslint-disable */` is reported by this rule too, whatever it
// names: it disables every rule, boundary rules included.
const notDisableableRules = [
  "local/no-client-import-of-server-folder",
  "local/no-client-import-of-services",
  "local/no-cross-domain-deep-import",
  "local/no-cross-layer-import",
  "local/require-server-action-suffix",
  "no-restricted-imports",
];

/**
 * A custom ESLint configuration for libraries that use Next.js.
 *
 * @type {import("eslint").Linter.Config[]}
 * */
export const nextJsConfig = withBinarySeverity([
  // Next.js and Fumadocs write these; they are build output, not source.
  {
    ignores: [
      ".next/**",
      ".source/**",
      "next-env.d.ts",
      "public/recording-player/**",
    ],
  },
  ...baseConfig,
  {
    ...pluginReact.configs.flat.recommended,
    languageOptions: {
      ...pluginReact.configs.flat.recommended.languageOptions,
      globals: {
        ...globals.serviceworker,
      },
    },
  },
  {
    plugins: {
      "@next/next": pluginNext,
    },
    rules: {
      ...pluginNext.configs.recommended.rules,
      ...pluginNext.configs["core-web-vitals"].rules,
    },
  },
  {
    plugins: {
      "react-hooks": pluginReactHooks,
      local: localRulesPlugin,
    },
    settings: { react: { version: "detect" } },
    rules: {
      // v7 preset: the React Compiler rules (`set-state-in-effect`, `refs`,
      // `purity`, `immutability`, `static-components`, ...) report the
      // patterns the compiler cannot optimise and that usually hide a bug.
      ...pluginReactHooks.configs["recommended-latest"].rules,
      // React scope no longer necessary with new JSX transform.
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
    },
  },
  // Every rule below is `error` with no environment gate and no per-scope
  // allowlist (ADR-0015): one lint mode, so lint-staged, CI and an agent
  // enforce the same set. A rule reporting anything here is a regression.
  // A rule may be switched off in a file, in writing (`base.js`), unless it
  // guards a boundary.
  {
    plugins: {
      "eslint-comments": pluginEslintComments,
    },
    rules: {
      "eslint-comments/no-restricted-disable": [
        "error",
        ...notDisableableRules,
      ],
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "local/require-server-action-suffix": "error",
      // A client file importing a runtime value from `src/server/` leaks
      // server-only code into the bundle, and for the errors bucket it is a
      // correctness problem too: `instanceof` does not survive serialization
      // (ADR-0012).
      "local/no-client-import-of-server-folder": [
        "error",
        clientServerImportOptions,
      ],
      "local/no-client-import-of-services": "error",
      // The serialization half of the same boundary: an import rule cannot see
      // a `DomainError` a client reaches by any other route, and the test is
      // always false either way (ADR-0012).
      "local/no-client-domain-error-instanceof": "error",
    },
  },
  {
    files: ["**/_services/**/*.{ts,tsx}"],
    rules: {
      "local/services-no-bare-error": "error",
      "local/services-verb-prefix": ["error", serviceVerbOptions],
      // The export half of the same file name: the prefix rule checks the
      // verb, this one checks that the file exports what its name declares.
      // A module exempt from the verb is exempt from the export too.
      "local/services-filename-matches-export": [
        "error",
        { exemptSuffixes: serviceVerbOptions.exemptSuffixes },
      ],
      // The other half of the verb convention: the prefix rule checks that the
      // name carries a read verb, this one checks that the name is true. It
      // reads the same closed list, passed from the same place.
      "local/services-read-never-writes": [
        "error",
        { readVerbs: serviceVerbOptions.readVerbs },
      ],
      "local/services-no-trpc-import": "error",
    },
  },
  {
    files: ["**/src/app/_domains/**/*.{ts,tsx}"],
    rules: {
      "local/no-cross-domain-deep-import": "error",
    },
  },
  {
    files: ["**/_features/**/*.{ts,tsx}"],
    rules: {
      "local/no-feature-nesting": "error",
    },
  },
  {
    // A `_types/` file is erased at compile time (ADR-0010): a runtime value
    // there belongs in `_helpers/`.
    files: ["**/_types/**/*.{ts,tsx}"],
    rules: {
      "local/types-folder-type-only": "error",
    },
  },
  {
    files: ["**/src/**/*.{ts,tsx}"],
    rules: {
      "local/require-use-client-suffix": ["error", useClientSuffixOptions],
      // The whole source tree, not the domains folder it used to be scoped to:
      // "never use default exports" is a repo-wide convention, so a component
      // outside a domain is held to it too.
      "local/no-default-export": ["error", noDefaultExportOptions],
      // The layer import table (ADR-0010, ADR-0011, ADR-0012, ADR-0013): one
      // rule over the whole source tree, whose rows scope themselves to the
      // folder each boundary belongs to.
      "local/no-cross-layer-import": ["error", { rows: layerImportRows }],
      // Both halves of the output type convention (ADR-0011), so the glob is
      // the whole source tree and not the services folder: the producer half
      // scopes itself to a read service, the consumer half forbids inferring
      // the same type from the router wherever a consumer lives.
      "local/require-service-output-type": "error",
      // Not import-shaped, so not a row of the table above: one half looks at
      // a call expression and the other at a filename. The whole source tree,
      // because both halves are about a file being in the wrong place.
      "local/require-inngest-function-placement": "error",
    },
  },
  ...componentShapeConfig,
  // MDX is the other half of the em dash convention of `base.js`, and ESLint
  // cannot parse it: `apps/web/src/mdx-no-em-dash.test.ts` reads those files
  // directly.
  {
    // react-hook-form, used by the web app only: the form state stays with the
    // form, and a form is not rewritten from an effect.
    files: ["**/src/**/*.{ts,tsx}"],
    rules: {
      "local/no-form-state-prop": "error",
      "local/no-form-mutation-in-effect": "error",
    },
  },
  {
    // TanStack Query: a component renders the four states of a query through
    // `matchQueryStatus`, so none of them can be forgotten.
    files: ["**/src/**/*.tsx"],
    rules: {
      "local/no-query-status-branch": "error",
    },
  },
  {
    // The rule checks the basename itself, so the glob is the app tree and
    // only `error.tsx` and `global-error.tsx` are read.
    files: ["**/src/app/**/*.tsx"],
    rules: {
      "local/error-boundary-renders-error-screen": "error",
    },
  },
  {
    // Test files only: the rule reads a `vi.mock()` call, which exists nowhere
    // else, and the boundary it names is a boundary for a test rather than for
    // production code.
    files: ["**/*.test.{ts,tsx}"],
    rules: {
      "local/no-relative-test-mock": "error",
    },
  },
  {
    // The bucket tiers of ADR-0010 and ADR-0011. The rule walks the path
    // itself, so the glob is the app tree.
    files: ["**/src/app/**/*.{ts,tsx}"],
    rules: {
      "local/app-file-placement": "error",
    },
  },
  {
    // The whole source tree rather than the test glob: a `*.spec.ts` name is
    // one of the reports, and the harness would never collect it. `e2e/` holds
    // the Playwright specs, where the naming flips.
    files: ["**/src/**/*.{ts,tsx}", "**/e2e/**/*.{ts,tsx}"],
    rules: {
      "local/test-file-placement": [
        "error",
        {
          // Tests that read the tree rather than one module, so no subject
          // file sits beside them.
          structuralCheckPathPatterns: [
            "/src/app/_domains/domain-cycles\\.test\\.ts$",
            "/src/mdx-no-em-dash\\.test\\.ts$",
            "/src/competitor-price-literals\\.test\\.ts$",
            "/src/plan-facts\\.test\\.ts$",
            "/src/former-api-names\\.test\\.ts$",
            "/src/widget-labels-documented\\.test\\.ts$",
            "/src/webhook-events-documented\\.test\\.ts$",
            "/src/mcp-tools-documented\\.test\\.ts$",
            "/src/mcp-connections-documented\\.test\\.ts$",
            "/src/api-v1-deprecation-post\\.test\\.ts$",
            "/src/server/server-only-alias\\.test\\.ts$",
            // Not structural: it tests the error formatter of `trpc.ts` under
            // a behaviour name. Listed until it is renamed `trpc.test.ts`.
            "/src/server/trpc/domain-error-mapping\\.test\\.ts$",
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.schema.ts"],
    rules: {
      "local/require-schema-conventions": ["error", schemaConventionOptions],
      "local/schema-must-be-pure-zod": ["error", schemaPurityOptions],
    },
  },
  {
    // Class strings show up in every file type the app lints, so this one is
    // not scoped to a glob.
    rules: {
      "local/no-raw-tailwind-colors": ["error", rawTailwindColorOptions],
    },
  },
  {
    // The server folder rule of the architecture document, enforced: a deep
    // import from here into the app tree fails lint, and so the pre-commit
    // hook.
    files: ["**/src/server/**/*.{ts,tsx}"],
    ignores: serverDeepImportExemptions,
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: serverDeepImportPatterns },
      ],
    },
  },
]);
