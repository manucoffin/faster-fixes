# ADR-0038: An API token's rights never widen, its Project coverage hides what it does not cover, and tokens are managed in the dashboard only

- **Status**: Accepted
- **Date**: 2026-12-14

## Context

An API token is bound to the Organization and carries three scopes today: `feedbacks:read`, `feedbacks:update_status` and `feedbacks:create`. v2 (ADR-0035) adds writes far beyond a Status change (assignment, triage fields, deletion, Projects, Reviewers, Webhook endpoints), and its driving customer runs agents over some 45 Projects. Tokens already issued stay valid on every version, so whatever the new model says applies to tokens created under the old one.

## Decision

- **One `read` / `write` pair per resource**, where `write` does not imply `read`, plus one finer scope, `comments:reply`, because a Reply emails someone outside the Organization.
- **Existing scopes never widen.** In v2 the legacy `feedbacks:update_status` allows a `PATCH /feedbacks/{id}` that touches `status` only, and the legacy `feedbacks:create` allows the Feedback import and nothing else. They stay stored as they are, keep working on v1, and are no longer offered when creating a token.
- **A token has a Project coverage**: every Project of the Organization, future ones included, or a chosen list that never widens by itself, the rule of a Webhook endpoint (ADR-0030). Existing tokens cover every Project.
- **A resource outside the coverage answers `404`**, not `403`, as a resource of another Organization does.
- **Some rights need full coverage**: creating a Project, the two webhook scopes, and managing Labels.
- **Tokens are managed in the dashboard only.** No token can create, change or revoke a token. `GET /api/v2/token` lets a token read itself, and nothing more.
- **A token does not change after creation**, apart from its name. Other rights mean a new token.
- **A token is its own Actor**, published as `api` with its id and name. It never acts on behalf of a Member.

## Alternatives considered

- **Aliasing the legacy write scopes to `feedbacks:write`.** Rejected: a token issued to set a Status would silently gain assignment, triage fields and deletion.
- **Finer per-action scopes** (`feedbacks:assign`, `feedbacks:delete`). Rejected: the one fine scope is kept for the call that reaches a person outside the Organization.
- **`403` outside the coverage.** Rejected: it reveals that the resource exists.
- **Token management through the API.** Rejected: a leaked secret must not mint others. "Everything the API exposes also exists in the dashboard" holds; the reverse was never the rule.
- **A typed prefix per kind of token.** Rejected: scopes combine freely and live in the database.

## Consequences

- The scope check of v2 is per field for legacy tokens, not per route.
- v1 applies the same model as a security fix: `feedbacks:write` satisfies its two write scopes, the coverage answers `404` in the v1 error shape, an expired token answers `401`.
- A chosen list may become empty when its Projects are deleted. The token stays, reads nothing and never widens to every Project.
- Onboarding a client site end to end through the API needs a token covering every Project.
- The MCP server announces a tool only to a token holding the scope REST asks for the same operation (ADR-0041).
