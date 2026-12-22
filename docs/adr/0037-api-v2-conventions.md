# ADR-0037: API v2 conventions follow published standards, with four choices of our own

- **Status**: Accepted
- **Date**: 2026-12-14

## Context

v1 has no pagination, an `{error, code}` body without field details, and mixes `page_url` with `pageUrl`. v2 (ADR-0035) sets its conventions once, since a published contract changes by additions only. The standing rule is to follow the published standard or the convergent practice of the primary sources before any house preference: cursor pagination, `snake_case`, RFC 9457 errors, `Idempotency-Key`. This ADR records only the choices a reader would question.

## Decision

- **Resources sit at the top level, and `project` is an optional filter.** Anything with a global identifier is addressed directly under the version (`/feedbacks`, `/reviewers`, `/videos`). Without the filter, a list covers every Project the token covers. One level of nesting only, for what does not exist without its parent (`/feedbacks/{id}/comments`).
- **One opaque `id` per resource.** A Project's `public_id` is a field and is accepted nowhere as an identifier in v2.
- **Status is a plain field of `PATCH /feedbacks/{id}`**, not an operation of its own. `PATCH` is JSON Merge Patch (RFC 7396). Archiving is the Archived Status; `DELETE` deletes for good.
- **Errors are RFC 9457 bodies** with two extension members: `code`, the stable value clients test, and `errors`, one `{pointer, code, detail}` per faulty field. Any invalid request answers `400`; `422` is used by idempotency only. A resource outside the caller's reach answers `404`, never `403`.
- **Strictness over leniency**: an unknown query parameter is a validation error, so a misspelled filter never returns an unfiltered list. A field without a value is published as `null`, never omitted.
- **The OpenAPI 3.1 document derived from the routes is the contract.** A copy is versioned in the repo and CI fails when it diverges, so a contract break shows in the diff of a pull request. The reference pages are generated from that copy; hand-written MDX keeps the guides only.
- **`?format=markdown` is outside the contract.** It is meant for reading, on Feedback only, and its layout may change without a new version.
- **Bearer token only, and no CORS headers.** An API token is an Organization secret and does not belong in a site's JavaScript.

## Alternatives considered

- **Resources nested under the Project** (`/projects/{id}/feedbacks`). Not kept: identifiers are global, and a caller acting for an Organization lists across its Projects in one call.
- **A separate operation for Status**, as v1 has. Not kept: v2 has one way to change a Feedback.
- **A hand-written reference**, as v1's `rest-api.mdx`. Not kept: nothing ties it to the routes, so it cannot fail CI.
- **`include` parameters, prefixed identifiers, a type discriminator on every object, optimistic concurrency.** Left out at launch; each is addable later without a break.

## Consequences

- A token restricted to a list of Projects reads the same top-level lists, filtered by its coverage (ADR-0038).
- The legacy scope `feedbacks:update_status` cannot map to a route any more: it becomes a per-field check on the general `PATCH` (ADR-0038).
- A change to a route's schema is a change to the versioned OpenAPI copy, reviewed as a contract change.
- The docs playground calls the API directly from the browser, same origin, with no proxy relaying `Authorization` headers.
