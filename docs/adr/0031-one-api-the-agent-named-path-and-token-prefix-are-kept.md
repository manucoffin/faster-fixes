# ADR-0031: There is one API, and its agent-named path and token prefix are kept

- **Status**: Accepted
- **Date**: 2026-12-04

## Context

Outbound webhooks need a return channel: a receiver gets a Webhook event, then reads the Feedback or sets its Status from its own tools. The Agent API already does both over plain HTTP (`/api/v1/agent`, `Authorization: Bearer ff_agent_...`). It was named when a coding agent was its only caller, and nothing in its contract is agent-specific. The customer who asked for "an API to update statuses" did not find it, because its name, its token and its docs present it as agent-only (issue #633).

## Decision

- **There is one API, and the Agent API is it.** The MCP server and a customer's script are two callers of the same API. No parallel "public API" is built next to it; extending the API extends this one.
- **Nothing is added for webhooks.** The Feedback id in a payload is all a receiver needs to call back. The token is scoped to the Organization, which matches the reach of a Webhook endpoint.
- **The path `/api/v1/agent` and the prefix `ff_agent_` are kept.** The name is known debt.
- **The presentation changes instead.** The docs call it the "REST API", and the credential is the **API token** in the glossary, the UI and the docs. Code identifiers (`agentToken`, the table) do not move.
- **Agent stays the domain term for the Status actor**, meaning any API token caller. The webhook payload, a new contract, publishes it as `api`.

## Alternatives considered

- **Rename the path and the prefix.** Rejected: it breaks every installed MCP configuration and every issued token.
- **Alias them** (`/api/v1` next to `/api/v1/agent`, a second prefix). Rejected: two contracts to maintain for a gain that docs and UI copy deliver alone.
- **A separate public API for scripts.** Rejected: two APIs over the same data drift apart, and the second would duplicate what the first already does.

## Consequences

- A reader finds "agent" in the URL, the token prefix and the code of an API documented as the "REST API". That mismatch is deliberate.
- The Status actor has two spellings: `agent` inside Faster Fixes and in Notification channels, `api` in a webhook payload.
- The technical rename, and the move of the Archived Status from `closed` to `archived`, belong to the public REST API effort that extends this API. Reopen this decision there.
- The rate limit of ADR-0007 applies to a webhook receiver as to any caller.

## Amendment 2026-12-14: the debt is settled by ADR-0035

The public REST API effort this decision deferred to has decided (issue #722, ADR-0035).

- **"There is one API" holds.** v2 is that API in its next version, not a parallel one.
- **The path `/api/v1/agent` is never renamed.** It is frozen and ends with v1; v2 has no `agent` segment.
- **The prefix `ff_agent_` is kept on tokens already issued**, which stay valid everywhere. New tokens carry `ff_api_`.
- **`closed` becomes `archived`** in the database and in v2; v1 keeps publishing `closed`, translated at its edge.
- **The Status actor generalises to the Actor**, whose kind for an API token caller is `api`, named with the token. The word `agent` appears in no new contract and survives in v1 payloads only.

The glossary entries that describe the retained prefix, path and literal change when v2 is built, not before.
