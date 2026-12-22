# ADR-0041: The MCP tool catalogue lives on the instance, the npm package is a bridge, and MCP never grants more than REST

- **Status**: Accepted
- **Date**: 2026-12-14

## Context

`@fasterfixes/mcp` 0.x is a stdio server that defines five tools itself, serves one Project per process and calls API v1. The redesign (issue #722) asks for an organization-wide MCP server with admin tools, usable by autonomous agents on servers and by hosted clients that cannot launch an npm process. What an agent reads through these tools is written by people outside the Organization: a Description or a Reply can come from any visitor of an Open origin.

## Decision

- **One catalogue, defined on the instance.** The MCP server is a remote endpoint served by the app at `/api/mcp`, outside `/api/v2` and outside the OpenAPI document (ADR-0036).
- **`@fasterfixes/mcp` 1.0.0 is a stdio bridge** that relays to that endpoint. A new tool needs no npm release, and a self-hosted instance announces the tools of its own version.
- **Tools call the domain services directly**, behind the same token, scope and Project coverage checks as REST. MCP never grants more than REST.
- **Scopes are the only gate.** A tool is announced only to a caller holding the scope REST asks for the same operation. There is no read-only flag and no toolset: a narrower token is how a team restricts an agent. Tool annotations are hints only.
- **No deletion tool.** Deleting a Project, a Reviewer, a Feedback or a Comment stays in REST and the dashboard, because a destructive tool sits one prompt injection away from being called.
- **A Reply and an Internal note are two tools**, so the server can withhold `reply_to_reviewer` from a caller without `comments:reply`, and a user can confirm each Reply in their client while auto-approving Internal notes.
- **One server for every Project the caller covers.** A default Project set at connection time is a filter, never a security limit.
- **The catalogue evolves by additions only.** A renamed tool keeps its old name as an alias, and an unchanged 0.x configuration keeps its five tools under the same names.

## Alternatives considered

- **stdio only.** Rejected: autonomous agents on servers and hosted tools cannot launch an npm process.
- **Remote only.** Rejected: it breaks every `npx` configuration and clients without HTTP.
- **A shared tools package embedded on both sides.** Rejected: two release trains for one catalogue.
- **A read-only mode or toolsets on the server.** Rejected: a second gate next to scopes, with nothing a token does not already express.
- **Deletion tools behind a `destructiveHint`.** Rejected: an annotation is a hint a client may ignore, and the text an agent reads is untrusted.

## Consequences

- The bridge stops with a clear message against an instance without `/api/mcp`: a self-hosted instance must be upgraded before its users move to 1.x.
- Taking a site offline through MCP is `update_project` with `widget_enabled: false` plus deactivating its Reviewers; removing it for good needs REST or the dashboard.
- Webhook endpoints, Attachment upload, Label management and Comment editing have no tool either; each is addable later, since the catalogue grows by additions.
- The Markdown a read tool returns frames what a Reviewer wrote as a quotation. That is a mitigation; the barriers are the missing deletion tools and the scopes.
- The package moves to the MCP SDK's v2 packages, so Node 20 and `zod` 4.
