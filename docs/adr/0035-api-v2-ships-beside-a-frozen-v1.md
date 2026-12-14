# ADR-0035: API v2 ships beside a frozen v1, and each version evolves by additions only

- **Status**: Accepted
- **Date**: 2026-12-14

## Context

The public API redesign (issue #722) needs three changes that are breaking by every definition: paginating the existing lists, a new error body, and renaming the `closed` literal to `archived`. ADR-0031 kept the `/api/v1/agent` path, the `ff_agent_` prefix and the `closed` literal as known debt and deferred them to this effort. The only in-repo caller of v1 is the published `@fasterfixes/mcp`, but customers' scripts and installed MCP configurations call it too, with tokens that cannot be reissued for them.

## Decision

- **The redesign ships as v2, under `/api/v2`**, with resources directly under the version and no `agent` segment. ADR-0031 holds: it is still one API, in its next version.
- **The Widget and Video review routes stay under `/api/v1`.** They are not part of the public API, do not migrate and are not documented as such.
- **v1 is frozen as soon as v2 exists**: bug and security fixes only, no new capability. The new token model counts as a security fix and applies to v1 (ADR-0038).
- **Every token already issued stays valid on every version**, with no forced rotation. New tokens carry the prefix `ff_api_`; the prefix is not part of the calling contract.
- **`closed` becomes `archived`** in the database and in v2. v1 keeps publishing `closed`, translated at its edge, and so does Payload version 1 of a Webhook endpoint (ADR-0032, amendment of 2026-12-14).
- **A caller through an API token is published as `api`** in every new contract. The word `agent` survives in v1 payloads only.
- **Inside a major version, the contract changes by additions only**, with no dated version header. A breaking change ships as a new resource or a new field, and as a new major version in the last resort. The docs tell clients to ignore unknown fields and unknown enum values.

### Turning v1 off

- **The deprecation starts on the day v2 reaches production**, with `@fasterfixes/mcp` 1.0.0. From then on every v1 response carries `Deprecation`, `Sunset` and a `Link` to the migration guide. `Sunset` is that day plus 12 months.
- **Each token keeps the date of its last v1 call.** A token "still calls v1" when it did so in the last 90 days.
- **At `Sunset`, v1 is turned off on the cloud only if no active token still calls it.** Otherwise the cut-off is postponed 3 months at a time, with no automatic cap. Turning v1 off while callers remain would be a new decision, never an automatism.
- **After the cut-off v1 answers `410 Gone`** in the v1 error shape, with an actionable sentence, since `@fasterfixes/mcp` 0.x shows it as it is.
- **The cut-off is a switch, not a deletion**: one environment variable for API v1 and Payload version 1 together. Its default becomes "off" in the first commit after `Sunset`; a self-hosted operator can turn v1 back on for 6 months, then the code is removed.

## Alternatives considered

- **Extending v1 in place.** Rejected: the three wanted changes break current callers.
- **New paths under `/api/v1`**, next to `/api/v1/agent`. Rejected: one version number would cover two contracts, and the Widget's own routes already live there.
- **Dated versions**, as GitHub and Stripe do. Rejected: one transformation set per version is too heavy for the team and for self-hosted instances.
- **Forcing a rotation to `ff_api_` tokens.** Rejected: the prefix serves secret scanners, not authorization, and a rotation breaks every installed configuration (the reason ADR-0031 gave for keeping the prefix).
- **A fixed cut-off date, brownouts, or a cut-off Organization by Organization.** Rejected: five frozen routes cost little to keep.

## Consequences

- Two contracts live side by side for at least 12 months: `camelCase`, `closed` and `comment` in v1, `snake_case`, `archived` and `description` in v2. The gap is documented in a hand-written migration guide.
- A reader finds `closed` in v1 code and `archived` in the database: the translation at the edge of v1 is deliberate.
- A field, once published in v2, is never removed, renamed or retyped. A value set that clients switch on only grows.
- The date `Sunset` announces may move later, never earlier.
- ADR-0031 is amended: the prefix and the literal it kept are settled here; the `/api/v1/agent` path is never renamed, it ends with v1.
