# Architecture Decision Records

This directory holds the architectural decisions for the Faster Fixes repo. Each ADR captures **one decision**, the alternatives that were considered, and the reasoning behind the choice — so a developer six months later can understand _why_ the codebase looks the way it does.

## Conventions

- One file per decision: `NNNN-short-kebab-title.md` (e.g. `0001-event-sourced-orders.md`).
- Numbering is monotonic and never reused, even if a decision is later superseded.
- ADRs are produced lazily by `/grill-with-docs` when an architectural decision actually needs to be pinned down. Don't create speculative ADRs upfront.

## Suggested template

```markdown
# ADR-NNNN: <decision>

- **Status**: Proposed | Accepted | Superseded by ADR-XXXX
- **Date**: YYYY-MM-DD

## Context

What's the situation? What forces are at play?

## Decision

What did we decide?

## Alternatives considered

Other options and why they were rejected.

## Consequences

What changes because of this? What new constraints does it create?
```

## Status

- [ADR-0001](./0001-marketing-demo-uses-internal-widget-core.md) — Marketing demo uses an internal widget Core, not new widget props.
- [ADR-0002](./0002-linear-oauth-uses-actor-app.md) — Linear OAuth uses `actor=app` for stable, app-scoped attribution.
- [ADR-0003](./0003-encrypt-tracker-tokens-at-rest.md) — Encrypt Tracker tokens at rest despite Better Auth's plaintext precedent.
- [ADR-0004](./0004-programmatic-blog-images.md) — Programmatic blog images.
- [ADR-0005](./0005-widget-identity-public-id-origin-auth.md) — Widget identifies its Project by a public ID, secured by allowed origins + reviewer token, not a secret API key.
- [ADR-0006](./0006-slack-uses-custom-bot-install-oauth.md) — Slack integration uses a custom bot-install OAuth route, not Better Auth social login.
- [ADR-0007](./0007-agent-api-rate-limit-is-an-abuse-backstop.md) — Agent API rate limit is an abuse backstop keyed per Organization, not an authorization or metering control.
- [ADR-0008](./0008-jira-oauth-uses-user-bound-3lo-tokens.md) — Jira Cloud authorizes via OAuth 2.0 (3LO) user-bound tokens, a deliberate deviation from ADR-0002.
- [ADR-0009](./0009-diagnostic-trail-capture.md) — The Widget captures a Diagnostic Trail of recent console and network activity, redacted client-side.
- [ADR-0010](./0010-app-folder-architecture.md) — App folder architecture: root `_features/` becomes `_domains/`, one bucket set at both tiers, cross-domain access through a per-domain `index.ts`.
- [ADR-0011](./0011-server-file-conventions.md) — Server file conventions: `_services/` is the data/IO layer, verb prefixes declare read versus write, tRPC is thin transport at the scope root.
- [ADR-0012](./0012-domain-errors-and-transport-mapping.md) — Domain errors: one closed `DomainError` vocabulary thrown by services, mapped exactly once at each transport boundary.
- [ADR-0013](./0013-package-extraction-boundaries.md): Package extraction boundaries are reuse-driven, layered and lazy; nothing is extracted from the app until a second consumer exists. Amended: framework Embeds sit at layer 2 and depend on `@fasterfixes/widget` only.
- [ADR-0014](./0014-one-integration-domain.md): One `integration` domain holds every external system, with per-provider subfolders.
- [ADR-0015](./0015-every-convention-rule-is-always-on.md): Every convention rule is always on at `error`; the `ESLINT_AGENT_RULES` gate is removed and CI lints the web app.
- [ADR-0016](./0016-one-vanilla-widget-framework-embeds-are-wrappers.md): The Widget is one vanilla DOM implementation in `@fasterfixes/widget`; the script embed and every framework package are wrappers around it. Amended: framework Embeds are a closed list (React, Vue, Angular, Svelte), one per rendering runtime, each exposing the seven-member control contract. Amended: the Angular Embed is a provider function plus an inject function returning signals, decorator-free and built without ng-packagr. Amended: the Svelte Embed is an install function called in the root component plus a context getter returning reactive properties, compiler-free and built without svelte-package. Amended: the Recording recorder is a second, version-pinned file loaded for Reviewers only, with its own size ceiling and no extra Content Security Policy requirement. Amended: with `captureRecording` off, the recorder loads on demand for a narrated Recording.
- [ADR-0017](./0017-rank-is-cleared-by-a-database-trigger.md): A Feedback's Rank lives in its own `feedback_rank` table, so reordering never bumps `Feedback.updatedAt`; a Postgres trigger clears it on every Status change, whatever the writer.
- [ADR-0018](./0018-custom-metadata-declared-by-the-site-never-returned-to-the-widget.md): Custom metadata is declared by the site through `customMetadata` in the Widget options (object or function evaluated at submit), stored in its own column and never returned to the Widget; the word is used in full across option, wire, storage and UI.
- [ADR-0019](./0019-one-feedback-entity-two-subjects.md): One `Feedback` entity for two subjects, a Project page or a Video, told apart by a nullable `projectId` / `videoId` pair under a CHECK constraint; `Reviewer` takes the same shape, and every per-Project scope (Rank, free cap) generalizes to the subject. Superseded by ADR-0020.
- [ADR-0020](./0020-video-belongs-to-a-project.md): A Video belongs to a Project, which becomes a client's scope with at most one website; `projectId` stays required on `Feedback` and `Reviewer` with a nullable `videoId`, one board per Project, and the Project links apply to video Feedback.
- [ADR-0021](./0021-recording-is-a-dom-replay-captured-retroactively.md): A Recording is a DOM replay (rrweb) captured retroactively from a buffer, not a screen video; screen video, a deliberate capture mode and server-side rendering to stills are deferred.
- [ADR-0022](./0022-recording-privacy-typed-values-never-captured.md): A Recording never holds what the Reviewer typed; page text is captured, the site marks the rest with `data-ff-mask` and `data-ff-block` (the latter also applies to the Screenshot), masking is browser-only, the switch is the `captureRecording` Widget option, on by default, and the team can remove a Recording. Amended: the voice of a narrated Recording is never filtered, and `narratedRecording` is its own switch.
- [ADR-0023](./0023-recording-playback-same-origin-scriptless-frame.md): A Recording plays on the dashboard's origin, in rrweb's script-less frame, inside a framed document with its own strict CSP; an opaque-origin sandbox is impossible with rrweb and a separate host is deferred.
- [ADR-0024](./0024-trello-status-mapping-is-configured-per-project-link.md): Trello has no status primitive, so the Trello Project link stores a User-chosen Status to list mapping; the list is the only signal in both directions, and a card archived from the `resolved` list leaves the Feedback resolved.
- [ADR-0025](./0025-tracker-status-sync-converges-on-a-mirrored-status.md): Tracker Status sync goes through one Status convergence module and an Issue link's Mirrored Status instead of a per-Tracker time window; inbound re-reads the Issue and changes the Feedback only when the link is not pending and the Issue's state really changed into one that does not mirror the Status.
- [ADR-0026](./0026-area-selection-stores-its-container-in-the-element-fields.md): An area Selection stores its container in the element fields (`selector`, `metadata.selectors`, `pinAnchor`), so installed Widgets place its Pin unchanged; the form is told by `metadata.selection.area`, and one reader labels the container "inside", never as the thing selected.
- [ADR-0027](./0027-narrated-recording-is-a-continuous-dom-replay-with-the-microphone.md): A narrated Recording is a continuous DOM replay (rrweb) plus the Reviewer's microphone, never a screen video, on every browser including phones; the voice is mandatory, the Recording resumes by itself after a full page load and stops there, keeping what was captured, when it cannot. Amends ADR-0021 on the deliberate mode.
- [ADR-0028](./0028-narrated-recording-voice-leaves-only-to-an-eu-transcription-sub-processor.md): The voice of a narrated Recording is processed in the EU only and never leaves Faster Fixes, except to the sub-processor that transcribes it (currently Mistral, behind an adapter); no audio link for agents, Trackers or Notification channels. Amended: the whole transcript leaves in a Webhook event; the audio rule is unchanged.
- [ADR-0029](./0029-narrated-recording-is-uploaded-in-one-atomic-request.md): A narrated Recording is uploaded in one atomic request through the API, under the 4 MiB body, with no direct upload to storage and no chunks; the five-minute maximum duration is structural.
- [ADR-0030](./0030-webhook-endpoints-are-owned-by-the-organization-with-project-coverage.md): A Webhook endpoint is owned by the Organization, not by a Project; each one covers every Project or a chosen list and picks its Webhook event types explicitly; `owner` and `admin` only, coverage never widens by itself, no backfill.
- [ADR-0031](./0031-one-api-the-agent-named-path-and-token-prefix-are-kept.md): There is one API and the Agent API is it; the docs call it the "REST API" and the credential the API token, while `/api/v1/agent` and `ff_agent_` are kept as known debt, with no alias and no parallel public API.
- [ADR-0032](./0032-webhook-payloads-evolve-by-additions-only.md): Webhook payloads evolve by additions only, with no version field and no version pinned per endpoint; a breaking change ships as a new Webhook event type.
- [ADR-0033](./0033-webhook-requests-follow-standard-webhooks-and-the-signing-secret-stays-readable.md): Webhook requests follow Standard Webhooks as it is and are always signed; the Signing secret is generated by Faster Fixes, encrypted at rest under a dedicated optional key, readable again by `owner` and `admin`, and rotated with a fixed 24 hour overlap.
- [ADR-0034](./0034-webhook-requests-are-filtered-at-connection-time.md): Webhook requests are filtered at connection time, on every Attempt, through `request-filtering-agent` on `node:https` rather than `fetch`; public unicast only, with an operator CIDR allowlist for self-hosted that never opens link-local and is ignored on cloud.
