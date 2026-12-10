# Where the public API can run: route handlers or a separate Hono app

Research for issue #724 (child of the map #722, "Map: public API redesign"). Facts and trade-offs, not a decision. External pages were read on 2026-12-10; repo paths are relative to the repo root. Where a source could not be read or does not say, this is stated.

## Synthesis

1. **Faster Fixes cloud runs on Vercel, as Vercel Functions in `fra1`.** No config file in the repo says so (there is no `vercel.json`), but the production site answers with `server: Vercel` and `x-vercel-id: cdg1::fra1::...` on both `/` and `/api/v1/agent/feedbacks` (observed with `curl -sI https://www.faster-fixes.com` on 2026-12-10), and the code assumes it: `apps/web/src/server/inngest/index.ts` ("before Vercel kills the request"), `VERCEL*` variables in `turbo.json` and `apps/web/src/utils/url/get-app-url.ts`, `@vercel/analytics` in `apps/web/package.json`. The Vercel plan, whether Fluid compute is enabled on the project, the database host and the storage provider used in production cannot be established from the repo.
2. **The hard limits belong to the Vercel Function, not to Next.js.** Request body 4.5 MB (20 MiB in public beta, opt-in, needs Fluid compute and the 4 GB memory tier on Pro or Enterprise); response body 4.5 MB unless streamed; duration 300 s by default with Fluid compute, 800 s maximum on Pro and Enterprise; streaming supported and counted inside the duration; concurrency "scales automatically"; 1,024 file descriptors per instance ([Vercel Functions limits](https://vercel.com/docs/functions/limitations), [duration](https://vercel.com/docs/functions/configuring-functions/duration), [Fluid compute](https://vercel.com/docs/fluid-compute)). A Hono app deployed on Vercel becomes Vercel Functions with the same limits ([Hono on Vercel](https://vercel.com/docs/frameworks/backend/hono)). Only a different host changes them.
3. **Of the planned surface, only attachments sent through the API hit a limit.** The 4.5 MB body already shapes the code: ADR-0029 states "the API accepts a request body of 4 MiB at most" (`docs/adr/0029-narrated-recording-is-uploaded-in-one-atomic-request.md`), and the Widget routes cap at 4 MiB and 5 MB (`apps/web/src/app/api/v1/feedback/narrated-recording/route.ts`, `apps/web/src/app/api/v1/feedback/route.ts`). A remote MCP endpoint does not hit one: Streamable HTTP lets the server answer each POST with plain `application/json` and refuse the GET stream with 405 ([MCP transports](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports)), and Vercel documents an MCP server as a Next.js route handler ([Deploy MCP servers to Vercel](https://vercel.com/docs/mcp/deploy-mcp-servers-to-vercel)). Long lists hit the 4.5 MB response limit only if unpaginated and unstreamed; v1 has no pagination today (map #722, "Existing ground").
4. **Presigned direct-to-storage uploads remove the body size and the upload duration from the API's path.** The API then handles two small JSON calls (sign, confirm). The repo already does this for dashboard uploads, up to 4 GB in 16 MiB parts (`apps/web/src/app/api/upload/route.ts`, `docs/systems/asset-storage.md`). What stays: a bucket CORS rule for browser uploads, a confirm step and orphaned objects, and on the local-disk provider the signed PUT targets the app's own `/api/storage` route, so the bytes still cross the Next.js server and the reverse proxy (`apps/web/src/server/storage/local.ts`, `apps/web/src/content/docs/self-hosting.mdx`). On R2, presigned URLs work only on the S3 API domain and HTML form POST uploads are not supported ([R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)).
5. **Nothing read forces the API out of Next.js route handlers.** With presigned uploads, no item of the planned surface exceeds a Vercel Function limit. Leaving is a choice about routing ergonomics, OpenAPI generation or host, not a necessity.
6. **Hono mounted inside Next.js changes the code, not the deployment.** One catch-all route handler (`app/api/[[...route]]/route.ts`, `handle(app)` from `@hono/vercel`, Node.js runtime) ([Hono on Next.js](https://hono.dev/docs/getting-started/nextjs)); Next.js documents this factory pattern for third-party libraries (`next/dist/docs/app/guides/backend-for-frontend.md`, "Library patterns"). Same Dockerfile, same hostname, same `@/` imports, same Prisma client, same limits. It adds Hono's router and middleware and makes `@hono/zod-openapi` available.
7. **A standalone Hono app on Node costs an extraction and a second process.** The domain services live inside `apps/web/src` behind the `@/*` alias (`apps/web/tsconfig.json`); 16 files there import `server-only`, which "the Next.js compiler resolves; node does not" (`apps/web/src/server/server-only-alias.test.ts`); `apps/web/src/server/auth/index.ts` imports `next/server` and `better-auth/next-js`. `@workspace/db` is already a package and works unchanged on Node. Self-hosted goes from one app container to two processes or services, and the reverse proxy gains a rule. On Vercel it is a second project, an external rewrite, or Vercel Services (beta), still under the limits of point 2.
8. **Cloudflare Workers lifts the body and duration limits and conflicts with the self-hosting requirement.** Workers accept 100 MB bodies on Free and Pro Cloudflare plans, have no wall-clock limit while the client is connected, 128 MB of memory per isolate, 30 s of CPU by default on the paid plan ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)). But: Prisma on Workers is in Preview ([Prisma edge overview](https://www.prisma.io/docs/orm/prisma-client/deployment/edge/overview)); a TCP socket cannot be shared across requests, so the module-level `prisma` singleton of `packages/database/index.ts` cannot be reused as is; the file system is in-memory and per request, so the local-disk storage provider cannot run; Workers cannot connect to localhost or private IPs. A self-hosted instance cannot run on Workers, so a Workers API means the same Hono app must also run on Node in the Docker image: two runtimes to build and test.
9. **Postgres access per option.** Route handlers, Hono in Next.js and Hono on Node keep today's path: `PrismaPg` or `PrismaNeon` chosen by hostname (`packages/database/adapter.ts`), one client per process. Workers need the `prisma-client` generator's `runtime = "workerd"`, `nodejs_compat`, a client per request, and in practice Hyperdrive, whose pooler runs in transaction mode with no session-level advisory locks, a 60 s query limit and about 20 origin connections on the free plan ([Hyperdrive pooling](https://developers.cloudflare.com/hyperdrive/concepts/connection-pooling/), [Hyperdrive limits](https://developers.cloudflare.com/hyperdrive/platform/limits/)).
10. **Better Auth, Inngest and the rate limiter do not discriminate between the Node options.** The public API authenticates with API tokens, not Better Auth sessions (`apps/web/src/app/api/v1/agent/_services/require-agent-auth.ts`); Better Auth matters only if session routes move, and then a different domain breaks cookies on Safari ([Better Auth cookies](https://www.better-auth.com/docs/concepts/cookies)). Inngest has serve handlers for Hono and Workers, and the functions can stay served by Next.js at `/api/inngest` while another app only sends events ([Inngest serve](https://www.inngest.com/docs/learn/serving-inngest-functions)). The rate limiter is one SQL upsert through Prisma (`apps/web/src/server/rate-limit/check-rate-limit.ts`): it runs wherever Prisma reaches Postgres.
11. **Hostname and CORS.** Today the API shares the app's origin: `NEXT_PUBLIC_FF_API_ORIGIN` defaults to `BASE_URL` (`docker-compose.yml`), `@fasterfixes/mcp` defaults to `https://www.faster-fixes.com` (`packages/mcp/src/config.ts`), CORS headers exist only for the Widget routes (`apps/web/src/proxy.ts`). A separate app keeps one hostname only with path routing in front (Vercel rewrite or Services on cloud, the operator's reverse proxy when self-hosted); otherwise it needs a second hostname, a second DNS record and TLS certificate for every self-hoster, and CORS for any browser caller. Existing v1 callers stay on the current host either way.
12. **OpenAPI from Zod.** `@hono/zod-openapi` 1.6.4 (peer `zod ^4.0.0`, `hono >=4.10.0`; the app is on `zod ^4.6.5`) derives the document from the routes themselves, so validation and documentation cannot drift, and it works identically in the three Hono options ([package.json](https://github.com/honojs/middleware/blob/main/packages/zod-openapi/package.json), [README](https://github.com/honojs/middleware/blob/main/packages/zod-openapi/README.md)). On plain route handlers there is no built-in generator: Zod 4's `z.toJSONSchema()` emits schema objects only ([Zod JSON Schema](https://zod.dev/json-schema)), and `zod-openapi` builds a full OpenAPI 3.1 document from a hand-maintained `paths` object ([zod-openapi README](https://github.com/samchungy/zod-openapi)); the schemas are shared with the handlers, the route table is not.

## How the app is hosted and built today

### Cloud

- Host: Vercel. Evidence is the response headers of the production site (`server: Vercel`, `x-vercel-id: cdg1::fra1::...`, `x-matched-path: /api/v1/agent/feedbacks`), read with `curl -sI` on 2026-12-10, plus the code references listed in Synthesis point 1. `fra1` in `x-vercel-id` indicates the function region.
- No `vercel.json` exists in the repo, so durations, regions and memory are set in the Vercel dashboard or left at defaults. This cannot be read from the repo.
- Route handlers run on the Node.js runtime: the only `runtime` export in `apps/web/src` is `"nodejs"` (`apps/web/src/app/og/[[...path]]/route.tsx`), and Proxy "defaults to using the Node.js runtime" in Next.js 16 (`apps/web/node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md`).
- The only `maxDuration` export is 60 s on the Inngest route (`apps/web/src/app/api/inngest/route.ts`).
- Next.js version: 16.5.0 (`apps/web/package.json`).

### Self-hosted

- One image: the root `Dockerfile` builds `web...` and starts `prisma migrate deploy` then `next start` on port 3000. `docker-compose.yml` adds `postgres:17-alpine` and a self-hosted Inngest server that syncs from `http://app:3000/api/inngest`.
- `BASE_URL`, the `NEXT_PUBLIC_*` variables and `STORAGE_BUCKET_NAME` are inlined at build time (`Dockerfile`, `apps/web/src/content/docs/self-hosting.mdx`).
- The operator provides a reverse proxy that terminates TLS and forwards to `127.0.0.1:3000` (`apps/web/src/content/docs/self-hosting.mdx`, "Reverse proxy").
- Storage is local disk by default in Compose (`STORAGE_PROVIDER: local`), S3 or R2 otherwise (`apps/web/src/server/storage/index.ts`).
- The self-hosting guide also names Vercel, Railway and Fly as hosts for the same Next.js app (`apps/web/src/content/docs/self-hosting.mdx`, "Requirements").

### Database

- `@workspace/db` (`packages/database`) is Prisma 7.2 with the `prisma-client` generator, ESM output, no `runtime` field (`packages/database/schema/schema.prisma`), and driver adapters: `PrismaNeon` when the host ends in `.neon.tech`, `PrismaPg` otherwise, overridable with `DATABASE_PROVIDER` (`packages/database/adapter.ts`).
- The client is a module-level singleton (`packages/database/index.ts`).

### API today

- Five agent routes under `apps/web/src/app/api/v1/agent`, each a `route.ts` that calls `requireAgentAuth`, parses with Zod, and maps `DomainError` to a response (for example `apps/web/src/app/api/v1/agent/feedbacks/route.ts`).
- `apps/web/src/proxy.ts` matches `/api/v1/widget/*` and `/api/v1/feedback/*` (for CORS) and excludes every other `/api` path, so agent API requests do not pass through Proxy. This matters because Next.js buffers request bodies up to 10 MB by default when Proxy runs (`apps/web/node_modules/next/dist/docs/app/api-reference/config/next-config-js/proxyClientMaxBodySize.md`).

## Limits of the current host against the planned surface

All figures from [Vercel Functions limits](https://vercel.com/docs/functions/limitations) unless noted.

| Limit            | Value                                                                                            | Notes                                                                                                                                                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request body     | 4.5 MB, 413 `FUNCTION_PAYLOAD_TOO_LARGE` beyond                                                  | 20 MiB in public beta for Node.js: needs Fluid compute, the Performance (4 GB) memory setting on Pro or Enterprise, and `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1`, project-wide.                                                                                                |
| Response body    | 4.5 MB                                                                                           | "except for streamed responses".                                                                                                                                                                                                                                            |
| Duration         | 300 s default; 300 s max on Hobby, 800 s on Pro and Enterprise; 1,800 s extended maximum in beta | With Fluid compute, enabled by default for projects created since 2025-04-23 ([Fluid compute](https://vercel.com/docs/fluid-compute)). Includes streamed responses. Exceeding returns 504.                                                                                  |
| Streaming        | Supported on Node.js                                                                             | A stream ends at `maxDuration` (`next/dist/docs/app/api-reference/file-conventions/route.md`). For idle long connections Vercel sends HTTP/2 PING frames; HTTP/1.1 clients may still be cut ([duration](https://vercel.com/docs/functions/configuring-functions/duration)). |
| Concurrency      | "Scales automatically based on demand"                                                           | With Fluid compute several invocations share one instance ([Fluid compute](https://vercel.com/docs/fluid-compute)).                                                                                                                                                         |
| Cold starts      | No figure published on the pages read                                                            | Fluid compute documents bytecode caching (Node 20+, production only) and pre-warming on production deployments.                                                                                                                                                             |
| File descriptors | 1,024 per instance, shared across concurrent executions                                          | Includes database connections.                                                                                                                                                                                                                                              |
| Memory           | 2 GB / 1 vCPU default; 4 GB / 2 vCPU max on Pro and Enterprise                                   |                                                                                                                                                                                                                                                                             |
| Bundle           | 250 MB uncompressed                                                                              |                                                                                                                                                                                                                                                                             |

Next.js itself adds no body limit to route handlers in the docs read; its generic caveat is that "some hosts deploy Route Handlers as lambda functions", so no shared state between requests, possibly no writable file system, timeouts, and no WebSockets (`next/dist/docs/app/guides/backend-for-frontend.md`, "Deployment environment").

### Attachment uploads

- Sent through the API, an attachment is capped at 4.5 MB on cloud. The existing caps were sized to that: 4 MiB for Recordings (`apps/web/src/app/api/v1/feedback/[id]/recording/route.ts`, `.../narrated-recording/route.ts`), and a nominal 5 MB for Screenshots (`apps/web/src/app/api/v1/feedback/route.ts`), which is above what the host accepts.
- Vercel's own guidance for larger uploads is to upload directly to storage, with the server only authorizing the upload ([Vercel KB: bypass the 4.5 MB limit](https://vercel.com/kb/guide/how-to-bypass-vercel-body-size-limit-serverless-functions)).
- On a self-hosted instance the limit is the operator's reverse proxy (`apps/web/src/content/docs/self-hosting.mdx`: nginx `client_max_body_size`, default `1m`).

### Remote MCP endpoint

- The Streamable HTTP transport needs one endpoint that accepts POST and GET. For a JSON-RPC request the server "MUST either return `Content-Type: text/event-stream` ... or `Content-Type: application/json`"; for GET it may "return HTTP 405 Method Not Allowed"; session IDs are optional ("MAY assign a session ID") ([MCP transports, 2025-06-18](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports)). A stateless, request-response MCP server therefore fits a function.
- The server "MUST validate the `Origin` header on all incoming connections" (same page).
- Vercel documents this in Next.js: `mcp-handler` v2 in `app/api/mcp/route.ts`, Streamable HTTP, each tool call bounded by the function's maximum duration, bearer token verification through `withMcpAuth`. `createMcpHandler` "returns a Web-standard handler", usable "in a Hono route by passing `c.req.raw`". It requires Node.js 22+, `@modelcontextprotocol/server@2` and `zod@4` ([Deploy MCP servers to Vercel](https://vercel.com/docs/mcp/deploy-mcp-servers-to-vercel)). The repo's stdio server uses `@modelcontextprotocol/sdk ^1.27.1` and `zod ^3.25.67` (`packages/mcp/package.json`).
- Cloudflare documents the same stateless shape on Workers: "each request gets a fresh `McpServer` from a factory function, so the server needs no Durable Object or session" ([Cloudflare remote MCP server guide](https://developers.cloudflare.com/agents/guides/remote-mcp-server/)).
- Not hit: body size (JSON-RPC messages), duration (unless a tool runs longer than 300 s).

### Long lists

- A JSON list response above 4.5 MB fails unless streamed. The agent API returns whole lists today and can return Markdown with timelines capped at 60,000 characters per Feedback (`apps/web/src/app/api/v1/agent/feedbacks/route.ts`, `apps/web/src/app/_domains/feedback/_helpers/format-feedback-markdown.ts`).
- Pagination or a streamed response removes the limit on any option; this is an API convention question, not a runtime one.

## What presigned direct-to-storage uploads remove

Removed from the API's path:

- The request body limit: the file goes from the client to the bucket. The API signs, then records the Asset.
- The upload duration and the memory held by the function (`docs/systems/asset-storage.md`, "Why we don't upload files through the server").

Already in the repo:

- `POST /api/upload` (better-upload) returns presigned URLs; Videos use multipart with 16 MiB parts up to 4,000,000,000 bytes (`apps/web/src/app/api/upload/route.ts`).
- The `StorageBackend` interface exposes `getSignedUrl` and an `uploadClient` for both providers (`apps/web/src/server/storage/types.ts`).

What remains or appears:

- **Local disk provider.** Its "presigned" PUT is a signed URL on the app's own `/api/storage/<bucket>` route, single PUT only (`apps/web/src/server/storage/local.ts`; "The local provider's upload client signs single PUTs only", `apps/web/src/app/api/upload/route.ts`). The bytes still pass through the Next.js server. On a self-hosted Docker instance that is bounded by the reverse proxy, not by a function. If a local-disk instance were deployed on Vercel, the 4.5 MB limit would apply to that PUT; local disk on Vercel is not a supported shape anyway (functions have no persistent disk; the guide asks for "persistent local disk").
- **Bucket CORS** for uploads from a browser on a customer's origin ([R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)). Server-side API callers (agents, scripts) are not subject to CORS.
- **R2 specifics**: presigned URLs "cannot be used with custom domains"; `POST` form uploads are "not currently supported"; expiry up to 7 days; the Content-Type can be bound by the signature. The page does not say whether a size limit can be bound by the signature; this was not established.
- **Two-step protocol and orphans**: the object can exist without an Asset row if the confirm call never arrives (`docs/systems/asset-storage.md`, "Orphan files in the bucket").
- **A prior ruling**: ADR-0029 rejected a presigned upload for the narrated Recording ("a new endpoint, a bucket CORS rule, and a second path for self-hosted instances whose storage is a local disk") and chose one atomic request. Attachments through the API would reopen the same trade-off for a different object.

## Option A: stay on Next.js route handlers

- **Deployment**: unchanged on cloud and self-hosted.
- **Limits**: those of the table above on cloud; none of its own when self-hosted with `next start`, apart from the 10 MB Proxy buffer on routes that Proxy matches.
- **Domain services**: direct imports through `@/`, as today.
- **Prisma, Better Auth, Inngest, rate limiter**: unchanged.
- **Routing and middleware**: one `route.ts` per path and method set; the shared pipeline is a function each handler calls (`requireAgentAuth`), plus `domainErrorResponse`. Next.js has no per-route middleware for route handlers other than the single Proxy file ("Only one `proxy` file is allowed per project", `next/dist/docs/app/guides/backend-for-frontend.md`).
- **OpenAPI**: nothing built in. Options read:
  - `z.toJSONSchema()` in Zod 4, with an `openapi-3.0` target, converts one schema to a schema object; `z.date()`, `z.bigint()` and transforms are unrepresentable and throw by default; `io: "input"` selects the input type ([Zod JSON Schema](https://zod.dev/json-schema)).
  - `zod-openapi`: `createDocument` produces an OpenAPI 3.1 document from a `paths` object whose `requestParams`, `requestBody` and `responses` are Zod schemas, with metadata through `.meta()` ([zod-openapi README](https://github.com/samchungy/zod-openapi)). The README lists a Fastify plugin and no Next.js integration.
  - `@asteasolutions/zod-to-openapi` is the generator `@hono/zod-openapi` depends on ([package.json](https://github.com/honojs/middleware/blob/main/packages/zod-openapi/package.json)); its own README was not read.
  - In all three the document is assembled next to the handlers: schemas are shared, the list of paths, methods and status codes is written a second time.
- **MCP**: a route handler, per Vercel's guide.
- **Hostname and CORS**: unchanged.

## Option B: Hono mounted inside the Next.js app

- **Shape**: `app/api/[[...route]]/route.ts` with `new Hono().basePath('/api')` and `export const GET = handle(app)`, `POST = handle(app)`, and so on; `handle` comes from `@hono/vercel`; supported "when using the Node.js runtime" ([Hono on Next.js](https://hono.dev/docs/getting-started/nextjs)). The catch-all can sit under a narrower prefix (for example a versioned folder) so it does not overlap the existing `/api/*` routes. How Next.js ranks an optional catch-all against sibling static routes is not stated in the bundled docs read (`next/dist/docs/app/api-reference/file-conventions/dynamic-routes.md`).
- **Deployment**: unchanged. One Dockerfile, one Vercel project, one hostname.
- **Limits**: identical to Option A; the request still enters a Vercel Function through Next.js. `maxDuration` is exported once from the catch-all file and applies to every route in it.
- **Domain services, Prisma, Better Auth, Inngest, rate limiter**: unchanged, same module graph, `server-only` and `@/` keep working because the Next.js compiler builds the file.
- **What it adds**: a router with method and path matching in one place, composable middleware (auth, scope, rate limit, error mapping, CORS per path), and `@hono/zod-openapi`.
- **What it costs**: a second routing model inside the app; Next.js conventions tied to file routes (typed routes, per-route segment config) no longer apply per endpoint; `hono` and `@hono/vercel` become direct dependencies (`hono` 4.12.9 is already in `pnpm-lock.yaml` as a transitive dependency).
- **OpenAPI**: `@hono/zod-openapi`, see below.
- **Portability**: the same Hono `app` object can later be served by `@hono/node-server` or exported for Workers, since Hono is built on Web standard `Request` and `Response`. The handlers' imports (Next.js-coupled modules) decide whether that move is cheap, not Hono.

## Option C: standalone Hono app on Node

- **Shape**: a new app in the monorepo served by `@hono/node-server` (`serve({ fetch: app.fetch, port })`), Node 18.14.1+ / 20+; `serve()` "wraps the node:http module", graceful shutdown is manual; Hono's docs include a multi-stage `node:22-alpine` Dockerfile ([Hono on Node.js](https://hono.dev/docs/getting-started/nodejs)).
- **Limits**: on a long-running Node server (the Docker image, Railway, Fly) there is no function limit; body size and timeouts are those of the reverse proxy and of the code. On Vercel it becomes Vercel Functions with Fluid compute ([Hono on Vercel](https://vercel.com/docs/frameworks/backend/hono)), so the limits of Option A apply again.
- **Sharing the domain services**: this is the main cost.
  - They live in `apps/web/src/app/_domains` and `apps/web/src/server`, imported through `@/*` (`apps/web/tsconfig.json`). A second app cannot import them without moving them to a workspace package or reaching across apps. ADR-0013 (`docs/adr/0013-package-extraction-boundaries.md`) sets the gate for a package at "consumed by two or more apps", records that nothing was extracted because "the repo holds one app", and forbids a package importing an app. A second app is exactly the second consumer that ADR describes, so the extraction it deferred would become due.
  - 16 files in `apps/web/src` import `server-only` (11 of them under `_domains` and `server`), which plain Node does not resolve (`apps/web/src/server/server-only-alias.test.ts`, `apps/web/vitest.config.ts`).
  - Next.js imports in server code are few: `apps/web/src/server/auth/index.ts` (`after` from `next/server`, `nextCookies`), `apps/web/src/server/trpc/context.ts`, two tRPC routers, `oauth-state-cookie.ts`, `list-published-testimonials.ts`. The agent API services reviewed (`require-agent-auth.ts`, `check-rate-limit.ts`) import only `@workspace/db`, other `@/` modules and `NextResponse` types.
- **Prisma and Postgres**: `@workspace/db` works unchanged on Node. Two processes mean two connection pools against the same database.
- **Better Auth**: mounting on Hono needs no adapter (`auth.handler(c.req.raw)`), and a session is read with `auth.api.getSession({ headers })` ([Better Auth on Hono](https://www.better-auth.com/docs/integrations/hono)). The current `auth` module would first have to shed its Next.js imports. Not needed if the app serves only token-authenticated routes.
- **Inngest**: `inngest/hono` exists ([Inngest serve](https://www.inngest.com/docs/learn/serving-inngest-functions)). The functions can stay on the Next.js app; a second app then only sends events, which needs an Inngest client and `INNGEST_EVENT_KEY` in production ([Inngest events](https://www.inngest.com/docs/events)). That page documents an HTTP Event API for "services without an SDK"; it does not state in so many words that an SDK app without a serve endpoint may send, so this was not confirmed from the source. Eleven files under `apps/web/src/app/_domains` call `inngest.send`.
- **Rate limiter**: `checkRateLimit` is one atomic `INSERT ... ON CONFLICT` through `prisma.$queryRaw` (`apps/web/src/server/rate-limit/check-rate-limit.ts`). It works from any process that shares the database, and two apps would share the same counters.
- **Self-hosted**: the image must start two servers, or Compose gains a service; a second port; the operator's reverse proxy needs a path or host rule; `docker-compose.yml`, `.env.docker.example` and the self-hosting guide change.
- **Cloud**: a second Vercel project with its own domain, or one domain through a rewrite to an external origin ([Vercel rewrites](https://vercel.com/docs/rewrites)), or Vercel Services, which "let you deploy multiple backends and frontends within a single Vercel project" with path rewrites and are "available in Beta on all plans" ([Vercel Services](https://vercel.com/docs/services)).
- **OpenAPI**: `@hono/zod-openapi`.

## Option D: Hono on Cloudflare Workers

### Limits

From [Workers limits](https://developers.cloudflare.com/workers/platform/limits/):

| Limit                | Value                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------- |
| Request body         | 100 MB on Free and Pro Cloudflare plans, 200 MB on Business, up to 5 GB on Enterprise |
| Response body        | No enforced limit                                                                     |
| Wall-clock duration  | No limit for HTTP requests while the client stays connected                           |
| CPU time per request | 10 ms on Workers Free; 30 s default, 5 min maximum on Workers Paid                    |
| Memory               | 128 MB per isolate                                                                    |
| Worker size          | 64 MiB uncompressed                                                                   |
| Startup              | Global scope must run within 1 second                                                 |
| Outgoing connections | 6 simultaneously waiting for response headers                                         |

The 128 MB isolate bounds any body that is buffered rather than streamed.

### Node compatibility

- With a compatibility date of 2026-08-04 or later, `nodejs_compat` is on by default; `node:crypto`, `node:fs`, `node:net`, `node:http`, `node:zlib`, `node:stream`, `node:buffer` and `AsyncLocalStorage` are listed as fully supported, `node:tls` and `node:dns` as partially supported, `node:child_process` as a non-functional stub ([Workers Node.js compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/)).
- `node:fs` is a "memory-based file system"; files in `/tmp` are "unique to each request" ([Workers node:fs](https://developers.cloudflare.com/workers/runtime-apis/nodejs/fs/)). The local-disk storage provider (`apps/web/src/server/storage/local.ts`) cannot run there.
- "`process.env` is not available in Cloudflare Workers" by default; Hono reads bindings from `c.env`, or `process.env` needs the `nodejs_compat_populate_process_env` flag ([Hono on Cloudflare Workers](https://hono.dev/docs/getting-started/cloudflare-workers)). `apps/web/src/server` and `apps/web/src/app/_domains` read `process.env` in 63 places.
- Outbound TCP: sockets "cannot be created in global scope and shared across requests"; connections to localhost and private IPs are disallowed; port 25 is blocked ([Workers TCP sockets](https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/)). The SMTP mailer (`nodemailer`) and the Webhook URL check (`node:dns/promises`, `apps/web/src/app/_domains/webhooks/_services/get-webhook-endpoint-url-refusal.ts`) were not tested against Workers; their compatibility is not established here.

### Prisma and Postgres

- Prisma lists Workers support as Preview; `pg` (node-postgres) and the Neon serverless driver are both supported there through their driver adapters ([Prisma edge overview](https://www.prisma.io/docs/orm/prisma-client/deployment/edge/overview)).
- `pg` on Workers "uses Cloudflare's `connect()` (TCP)" and needs `nodejs_compat`; Prisma's examples create the adapter and `PrismaClient` inside `fetch` and call `ctx.waitUntil(prisma.$disconnect())`; a local database "is not reachable from Cloudflare Workers" ([Prisma: deploy to Cloudflare](https://www.prisma.io/docs/orm/prisma-client/deployment/edge/deploy-to-cloudflare)).
- The `prisma-client` generator has a `runtime` field with `workerd` (alias `cloudflare`); the default is `nodejs` ([Prisma generators](https://www.prisma.io/docs/orm/prisma-schema/overview/generators)). The repo's schema sets none, so one generated client cannot serve both Node and Workers without a second generator output.
- Consequence for this repo: `packages/database/index.ts` creates the client at module scope and every service imports that singleton. On Workers the client must be created per request, so the services need the client passed in or resolved from request context.
- Hyperdrive pools connections for Workers. Its pooler "operates in transaction mode"; `SET` lasts for a transaction; session-level advisory locks are unsupported; wrapping several operations in one transaction is "not recommended" ([Hyperdrive connection pooling](https://developers.cloudflare.com/hyperdrive/concepts/connection-pooling/)). Limits: about 20 origin connections per configuration on Free, up to 1,500 on Paid; queries are terminated after 60 s ([Hyperdrive limits](https://developers.cloudflare.com/hyperdrive/platform/limits/)). The code uses `$transaction` in 23 places under `apps/web/src` and no session-level advisory lock was found by search.
- Cloudflare's Prisma page for Hyperdrive documents a different Prisma API (`@prisma/orm-postgres`, a `contract.prisma` file) than the Prisma 7.2 client and `@prisma/adapter-pg` this repo uses, and warns "do not share a module-level client across requests" ([Hyperdrive with Prisma ORM](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/prisma-orm/)). No Cloudflare page read shows the repo's exact Prisma setup behind Hyperdrive.
- Migrations run from the CLI against the direct database URL, not through Hyperdrive (same page).

### Better Auth, Inngest, rate limiter

- Better Auth: the Hono integration page links to a separate Cloudflare guide for Workers configuration; that guide was not read. Not needed for token-authenticated routes.
- Inngest: `inngest/cloudflare` exists; Workers need Node.js compatibility "so Inngest can use AsyncLocalStorage" and a bindings middleware to pass Wrangler variables ([Inngest serve](https://www.inngest.com/docs/learn/serving-inngest-functions)).
- Rate limiter: the same SQL upsert, through a per-request Prisma client; each API call then opens a pooled connection for it.

### Self-hosted, hostname, CORS

- A self-hosted instance runs from the Dockerfile on the operator's server, often with Postgres on a private network and files on local disk. Workers reach neither (private IPs disallowed, no persistent file system). The self-hosted build therefore has to run the same Hono app on Node (Option C), and the code must stay within what both runtimes support.
- On cloud, the API would leave Vercel: a separate hostname on Cloudflare, or the current hostname through a Vercel rewrite to an external origin, in which case requests cross Vercel's network before reaching the Worker ([Vercel rewrites](https://vercel.com/docs/rewrites)). Whether Vercel's body limit applies to externally rewritten requests is not stated on that page.
- The database would be reached from Cloudflare's network instead of from `fra1`; Hyperdrive is Cloudflare's answer to that distance. No latency figure was read.

### OpenAPI

- `@hono/zod-openapi`, exported with `export default app` ([Hono Zod OpenAPI example](https://hono.dev/examples/zod-openapi)).

## `@hono/zod-openapi` (Options B, C and D)

- "An extended Hono class that supports OpenAPI": routes are declared with `createRoute` (method, path, request parts, responses) and registered with `app.openapi(route, handler)`; the handler reads validated input through `c.req.valid(...)`; `app.doc('/doc', {...})` serves the document ([Hono Zod OpenAPI example](https://hono.dev/examples/zod-openapi)).
- `z` must be imported from `@hono/zod-openapi`, and `.openapi()` adds metadata (same page). Existing schemas written against `zod` directly (for example `apps/web/src/app/api/v1/agent/_services/agent.schema.ts`) would be re-declared or wrapped.
- Version 1.6.4; peer dependencies `hono >=4.10.0` and `zod ^4.0.0`; depends on `@asteasolutions/zod-to-openapi ^9.1.0` and `@hono/zod-validator` ([package.json](https://github.com/honojs/middleware/blob/main/packages/zod-openapi/package.json)).
- From the [README](https://github.com/honojs/middleware/blob/main/packages/zod-openapi/README.md): a `defaultHook` on the `OpenAPIHono` constructor formats validation errors for all routes and can be overridden per route; `app.doc31()` and `getOpenAPI31Document()` produce OpenAPI 3.1; security schemes are registered with `app.openAPIRegistry.registerComponent('securitySchemes', ...)`; per-route middleware goes in `createRoute`; `hide: true` excludes a route. Limitations: plain `Hono` instances contribute no definitions and only direct sub-apps are merged; header keys must be lowercase; long `.openapi()` chains slow type-checking.
- The current error shape `{error, code}` with a bare "Validation failed" (map #722) could be produced or changed in the `defaultHook`.

## Per-concern summary

| Concern          | A: route handlers                                        | B: Hono in Next.js       | C: Hono on Node                                                       | D: Hono on Workers                                                 |
| ---------------- | -------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Cloud limits     | Vercel Function                                          | Vercel Function          | Vercel Function if on Vercel; none on a Node server                   | Workers limits                                                     |
| Body through API | 4.5 MB (20 MiB beta)                                     | Same                     | Same on Vercel                                                        | 100 MB on Free and Pro                                             |
| Domain services  | Direct                                                   | Direct                   | Extraction to a package; `server-only` and `next/*` imports to remove | Same as C, plus per-request Prisma client and `process.env` access |
| Prisma           | Unchanged                                                | Unchanged                | Unchanged, second pool                                                | Preview; `workerd` runtime; per-request client; Hyperdrive         |
| Better Auth      | Unchanged                                                | Unchanged                | Mountable; module needs de-coupling from Next.js                      | Separate Cloudflare guide, not read                                |
| Inngest          | Unchanged                                                | Unchanged                | Send events; functions can stay in Next.js                            | `inngest/cloudflare`, bindings middleware                          |
| Rate limiter     | Unchanged                                                | Unchanged                | Same SQL, shared counters                                             | Same SQL through per-request client                                |
| Self-hosted      | One image, one process                                   | Same                     | Two processes or services, proxy rule                                 | Not possible; needs Option C alongside                             |
| Hostname         | Current                                                  | Current                  | Path routing to keep one, else a second                               | Second hostname or external rewrite                                |
| OpenAPI          | `zod-openapi` or `z.toJSONSchema`, paths written by hand | `@hono/zod-openapi`      | `@hono/zod-openapi`                                                   | `@hono/zod-openapi`                                                |
| Remote MCP       | Route handler (`mcp-handler`)                            | Hono route (`c.req.raw`) | Hono route                                                            | Stateless handler, no Durable Object                               |

## Not established

- The Vercel plan of the cloud project, whether Fluid compute is enabled on it (default only for projects created since 2025-04-23), and its configured default duration. These decide whether the 300 s default or an older, shorter default applies, and whether the 20 MiB body beta is reachable.
- The production database host (Neon or other) and storage provider. The self-hosting guide calls R2 "the default".
- Cold start durations on Vercel and on Workers: no figure on the pages read.
- Whether Vercel's body limit applies to requests rewritten to an external origin.
- Whether a presigned PUT can bind a maximum size on R2.
- How Next.js ranks an optional catch-all route against sibling static routes.
- `nodemailer` and `node:dns/promises` behavior on Workers.
- Better Auth's Cloudflare guide and the README of `@asteasolutions/zod-to-openapi` were not read.
