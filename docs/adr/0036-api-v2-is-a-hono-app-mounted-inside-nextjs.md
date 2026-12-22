# ADR-0036: The public API v2 is a Hono app mounted inside Next.js

- **Status**: Accepted
- **Date**: 2026-12-14

## Context

API v1 is five plain Next.js route handlers with a hand-written reference page. v2 (ADR-0035) is a much larger surface whose reference must come from an OpenAPI document. The question was whether the API should leave Next.js for an app of its own, Hono being the candidate and Cloudflare Workers a possible host. Research found no limit that forces the move: the cloud runs on Vercel, the only limit the planned surface meets is the 4.5 MB request body, and presigned uploads take files out of the API's path. Every capability must also work on a self-hosted instance, which is one Dockerfile and one process.

## Decision

- **v2 is a Hono app inside `apps/web`.** One catch-all route handler under `/api/v2` hands every request to it, in the same process, on the Node.js runtime.
- **`@hono/zod-openapi` declares the routes**, so validation and the OpenAPI document share one source.
- **Same host, same origin, same single Dockerfile.** No `api.` hostname is introduced.
- **The motive is code quality only**: a router, middlewares and a derived OpenAPI document. Independence from Vercel and a separately deployed or scaled API answer no current need and are not goals.
- **Handlers are thin**: authenticate, validate, call a domain service, shape the response. Business logic stays in the domain services shared with tRPC (ADR-0011), which is what keeps the dashboard and the API doing the same thing.
- **A lint rule forbids `next/*` imports in the Hono app's own code** (routes, middlewares, schemas), not in the services it calls, so the app stays movable.
- **The Widget routes, the Video review routes and the frozen v1 routes stay plain route handlers.** They are not rewritten.
- **The MCP server is served by the same Hono app**, at `/api/mcp` in a route file of its own (ADR-0041).

## Alternatives considered

- **Plain route handlers.** Rejected: the OpenAPI route table would be maintained by hand and could drift from the code.
- **A standalone Hono app on Node.** Rejected: it requires extracting the domain services from `apps/web` (ADR-0013 extracts nothing before a second consumer exists) and a second process for every self-hosted instance, for no present benefit.
- **Cloudflare Workers.** Rejected for as long as self-hosting is a requirement.

## Consequences

- The repo has three HTTP styles on purpose: tRPC for the dashboard, plain route handlers for the Widget, Video review and v1, and Hono for v2 and MCP. A new public endpoint goes in the Hono app, never in a new route handler.
- Moving v2 to a standalone app later costs the service extraction avoided today, and nothing else.
- The Docker build stage needs a larger Node heap once Hono and the MCP SDK are in.
- A dedicated `api.` hostname can be added on the cloud later as a rewrite, without a code change.
